import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  startAuction as startAuctionApi,
  listAuctions,
  placeBid as placeBidApi,
  closeAuction as closeAuctionApi,
} from "../services/api";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const defaultSetup = {
  startAmount: 25000,
  increment: 5000,
  duration: 1,
  streamMode: "screen",
};

const adaptAuction = (raw) => {
  if (!raw) return null;
  return {
    id: raw.id,
    host: raw.host_name || raw.host || "Anfitrión",
    hostId: raw.host_id || raw.hostId,
    streamMode: raw.stream_mode || raw.streamMode || "screen",
    startAmount: Number(raw.start_amount ?? raw.startAmount ?? 0),
    increment: Number(raw.increment ?? 0),
    currentBid: Number(raw.current_bid ?? raw.currentBid ?? 0),
    status: raw.status || "LIVE",
    endsAt: raw.ends_at ? new Date(raw.ends_at) : raw.endsAt ? new Date(raw.endsAt) : null,
    startedAt: raw.started_at ? new Date(raw.started_at) : raw.startedAt ? new Date(raw.startedAt) : new Date(),
    viewerCount: Number(raw.viewer_count ?? raw.viewers ?? 0),
    bids: Array.isArray(raw.bids)
      ? raw.bids.map((b) => ({
          ...b,
          timestamp: b.timestamp ? new Date(b.timestamp) : new Date(),
          amount: Number(b.amount ?? 0),
        }))
      : [],
  };
};

const initialChat = [
  { id: 1, author: "Sistema", message: "La sala de subastas está lista para comenzar.", timestamp: new Date() },
  { id: 2, author: "Moderador", message: "Recuerda respetar el incremento mínimo y mantener el chat cordial.", timestamp: new Date() },
];

function Countdown({ endsAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return <span>En vivo</span>;
  const diff = endsAt.getTime() - now;
  if (diff <= 0) return <span>Cerrando...</span>;
  const mins = Math.round(diff / 60000);
  if (mins < 60) return <span>{mins} min restantes</span>;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return (
    <span>
      {hours}h {rem}m restantes
    </span>
  );
}

export default function Subasta() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [setup, setSetup] = useState(defaultSetup);
  const [auction, setAuction] = useState(null);
  const [chatMessages, setChatMessages] = useState(initialChat);
  const [chatInput, setChatInput] = useState("");
  const [customBid, setCustomBid] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [loading, setLoading] = useState(true);

  const viewerName = user?.nombre || user?.username || user?.email || "Invitado";
  const viewerId = user?.id || viewerName;
  const requireLogin = !user;

  const loadLiveAuction = async () => {
    setLoading(true);
    try {
      const { data } = await listAuctions();
      if (Array.isArray(data) && data.length > 0) {
        setAuction(adaptAuction(data[0]));
      } else {
        setAuction(null);
      }
    } catch (err) {
      console.warn("No se pudieron cargar subastas activas", err?.message || err);
      setAuction(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLiveAuction();
  }, []);

  const startAuction = async () => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    if (auction && auction.hostId === viewerId) return;
    setIsStarting(true);
    try {
      const durationHours = Math.min(5, Math.max(0.25, Number(setup.duration) || 0));
      const payload = {
        start_amount: Math.max(1000, Number(setup.startAmount) || 0),
        increment: Math.max(500, Number(setup.increment) || 0),
        duration_hours: durationHours,
        stream_mode: setup.streamMode,
      };
      const { data } = await startAuctionApi(payload);
      setAuction(adaptAuction(data.auction || data));
      setChatMessages([
        ...initialChat,
        {
          id: Date.now(),
          author: "Sistema",
          message: `${viewerName} inició una subasta en vivo con inicio en ${currencyFormatter.format(payload.start_amount)}.`,
          timestamp: new Date(),
        },
      ]);
    } catch (err) {
      window.alert(err?.response?.data?.message || "No se pudo iniciar la subasta");
    } finally {
      setIsStarting(false);
    }
  };

  const finishAuction = async () => {
    if (!auction || auction.hostId !== viewerId) return;
    setIsFinishing(true);
    try {
      if (auction.id) await closeAuctionApi(auction.id);
      setAuction(null);
      setChatMessages((prev) => [
        ...prev,
        { id: Date.now(), author: "Sistema", message: "Subasta cerrada.", timestamp: new Date() },
      ]);
    } catch (err) {
      window.alert(err?.response?.data?.message || "No se pudo cerrar la subasta");
    } finally {
      setIsFinishing(false);
    }
  };

  const placeBid = async (amount) => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    if (!auction) return;
    const parsed = Math.round(Number(amount) || 0);
    if (!parsed || parsed < auction.currentBid + auction.increment) {
      window.alert("La puja debe ser mayor o igual al mínimo permitido.");
      return;
    }
    try {
      await placeBidApi(auction.id, parsed);
      setAuction((prev) =>
        prev
          ? {
              ...prev,
              currentBid: parsed,
              bids: [
                {
                  id: Date.now(),
                  bidder: viewerName,
                  bidderId: viewerId,
                  amount: parsed,
                  timestamp: new Date(),
                },
                ...(prev.bids || []),
              ].slice(0, 20),
            }
          : prev
      );
      setCustomBid("");
    } catch (err) {
      window.alert(err?.response?.data?.message || "No se pudo registrar la puja");
    }
  };

  const quickBids = useMemo(() => {
    if (!auction) return [];
    return Array.from({ length: 4 }, (_, idx) =>
      Math.round(auction.currentBid + auction.increment * (idx + 1))
    );
  }, [auction]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">Subasta en línea</p>
        <h1 className="text-3xl font-semibold text-slate-900">Transmite y recibe pujas en vivo</h1>
        <p className="text-sm text-slate-600">
          Organiza subastas en directo para tus ítems o servicios gamer y permite que la comunidad participe con incrementos guiados.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : auction ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs uppercase font-semibold tracking-wider text-emerald-500">Subasta en progreso</p>
                  <h2 className="text-2xl font-semibold text-slate-900">
                    {auction.host} está compartiendo {auction.streamMode === "screen" ? "pantalla" : "cámara"}
                  </h2>
                  <p className="text-sm text-slate-500">
                    <Countdown endsAt={auction.endsAt} />
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">Puja actual</p>
                  <p className="text-3xl font-semibold text-slate-900">{currencyFormatter.format(auction.currentBid)} CLP</p>
                  <p className="text-xs text-slate-400">Incrementos de {currencyFormatter.format(auction.increment)}</p>
                </div>
              </div>

              <div className="mt-6">
                <div className="relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center">
                  <div className="text-sm text-center px-6">
                    {auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando cámara"}
                  </div>
                  <div className="absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white">
                    En vivo
                  </div>
                  <div className="absolute bottom-3 left-3 text-xs text-white/80 bg-black/40 rounded-full px-3 py-1">
                    {auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando cámara"}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-3">
                {user ? (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-700">Pujar al instante</p>
                    <div className="flex flex-wrap gap-2">
                      {quickBids.map((v, idx) => (
                        <button
                          key={`quick-bid-${v}-${idx}`}
                          type="button"
                          onClick={() => placeBid(v)}
                          className="rounded-xl border px-3 py-2 text-sm font-semibold border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
                        >
                          {currencyFormatter.format(v)}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="number"
                        value={customBid}
                        onChange={(e) => setCustomBid(e.target.value)}
                        placeholder="Ingresa tu oferta"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => customBid && placeBid(customBid)}
                        className="rounded-xl px-5 py-2 text-white font-semibold bg-emerald-500 hover:bg-emerald-400"
                      >
                        Enviar puja
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-rose-500">Debes iniciar sesión para pujar.</p>
                )}
              </div>

              <div className="mt-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold text-slate-700">Historial de pujas</p>
                  <p className="text-xs text-slate-400">Últimas {auction.bids.length} pujas</p>
                </div>
                {auction.bids.length === 0 ? (
                  <p className="text-sm text-slate-500">Aún no hay pujas. Sé el primero en participar.</p>
                ) : (
                  <ul className="space-y-2">
                    {auction.bids.map((bid, idx) => (
                      <li
                        key={`${bid.id || idx}`}
                        className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-2 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{bid.bidder || bid.bidder_name}</p>
                          <p className="text-xs text-slate-400">
                            {bid.timestamp instanceof Date
                              ? bid.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })
                              : ""}
                          </p>
                        </div>
                        <p className="text-base font-semibold text-slate-900">{currencyFormatter.format(bid.amount)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {auction.hostId === viewerId && (
                <div className="mt-6 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={finishAuction}
                    disabled={isFinishing}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    {isFinishing ? "Cerrando..." : "Finalizar subasta"}
                  </button>
                  <Link
                    to="/subasta"
                    className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Configurar transmisión
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6 flex flex-col h-full">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs font-semibold text-indigo-500 uppercase tracking-wide">Chat interactivo</p>
                  <h3 className="text-xl font-semibold text-slate-900">Participa en vivo</h3>
                </div>
                <span className="text-xs text-slate-400">{chatMessages.length} mensajes</span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {chatMessages.map((msg) => (
                  <div key={msg.id} className="rounded-2xl bg-slate-50 px-3 py-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-600">{msg.author}</span>
                        <span>
                          {msg.timestamp instanceof Date
                            ? msg.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })
                            : ""}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700">{msg.message}</p>
                  </div>
                ))}
              </div>
              <form
                className="mt-4 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  setChatMessages((prev) => [
                    ...prev,
                    { id: Date.now(), author: viewerName, message: chatInput.trim(), timestamp: new Date() },
                  ]);
                  setChatInput("");
                }}
              >
                <input
                  type="text"
                  placeholder="Escribe en el chat"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  Enviar
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6 space-y-4">
          <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">No hay subastas en vivo</p>
          <h2 className="text-2xl font-semibold text-slate-900">Crea una sala y recibe pujas en minutos</h2>
          <p className="text-sm text-slate-500">
            Cuando inicies una subasta, aquí verás la transmisión, el progreso en CLP y el historial actualizado.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Monto inicial (CLP)</label>
              <input
                type="number"
                min={1000}
                value={setup.startAmount}
                onChange={(e) => setSetup((p) => ({ ...p, startAmount: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Incremento mínimo (CLP)</label>
              <input
                type="number"
                min={500}
                value={setup.increment}
                onChange={(e) => setSetup((p) => ({ ...p, increment: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Duración (horas)</label>
              <input
                type="number"
                min={0.25}
                max={5}
                step={0.25}
                value={setup.duration}
                onChange={(e) => setSetup((p) => ({ ...p, duration: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700">Modo de transmisión</label>
              <select
                value={setup.streamMode}
                onChange={(e) => setSetup((p) => ({ ...p, streamMode: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="screen">Compartir pantalla</option>
                <option value="camera">Mostrar cámara</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={startAuction}
              disabled={isStarting}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {isStarting ? "Iniciando..." : "Iniciar subasta"}
            </button>
            <Link to="/planes" className="text-sm font-semibold text-slate-600 hover:text-slate-800">
              Conoce cómo mejorar tus subastas →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
