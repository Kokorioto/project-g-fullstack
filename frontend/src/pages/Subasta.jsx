import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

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

const createInitialChat = () => [
  { id: 1, author: "Sistema", message: "La sala de subastas está lista para comenzar.", timestamp: new Date() },
  { id: 2, author: "Moderador", message: "Recuerda respetar el incremento mínimo y mantener el chat cordial.", timestamp: new Date() },
];

const AUCTION_STORAGE_KEY = "project-g-live-auction";
const VIEWER_SESSION_KEY = "project-g-viewer-session-id";
const WALLET_STORAGE_KEY = "project-g-auction-wallet";
const LIVE_REPORT_REASONS = [
  { id: "content", label: "Contenido inapropiado" },
  { id: "spam", label: "Spam o estafa" },
  { id: "otros", label: "Otra razón" },
];

const CHAT_REPORT_REASONS = [
  { id: "abuse", label: "Conducta abusiva" },
  { id: "spam", label: "Spam / publicidad" },
  { id: "otros", label: "Otra razón" },
];

const normalizeAuction = (data) => {
  if (!data) return null;
  return {
    ...data,
    startedAt: data.startedAt ? new Date(data.startedAt) : null,
    endsAt: data.endsAt ? new Date(data.endsAt) : null,
    bids: Array.isArray(data.bids)
      ? data.bids.map((bid) => ({
          ...bid,
          timestamp: bid.timestamp ? new Date(bid.timestamp) : new Date(),
        }))
      : [],
    updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
  };
};

const serializeAuction = (data) => {
  if (!data) return null;
  return {
    ...data,
    startedAt: data.startedAt instanceof Date ? data.startedAt.toISOString() : data.startedAt,
    endsAt: data.endsAt instanceof Date ? data.endsAt.toISOString() : data.endsAt,
    bids: Array.isArray(data.bids)
      ? data.bids.map((bid) => ({
          ...bid,
          timestamp: bid.timestamp instanceof Date ? bid.timestamp.toISOString() : bid.timestamp,
        }))
      : [],
    updatedAt: data.updatedAt instanceof Date ? data.updatedAt.toISOString() : data.updatedAt,
  };
};

const readStoredAuction = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUCTION_STORAGE_KEY);
    if (!raw) return null;
    return normalizeAuction(JSON.parse(raw));
  } catch (error) {
    console.warn("No se pudo leer la subasta desde localStorage", error);
    return null;
  }
};

const persistStoredAuction = (auction) => {
  if (typeof window === "undefined") return;
  try {
    if (!auction) {
      window.localStorage.removeItem(AUCTION_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AUCTION_STORAGE_KEY, JSON.stringify(serializeAuction(auction)));
  } catch (error) {
    console.warn("No se pudo persistir la subasta en localStorage", error);
  }
};

const readWalletBalance = () => {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
};

const persistWalletBalance = (amount) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WALLET_STORAGE_KEY, String(amount));
  } catch {
    /* ignore */
  }
};

export default function Subasta() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showSetup, setShowSetup] = useState(false);
  const [setup, setSetup] = useState(defaultSetup);
  const [auction, setAuction] = useState(() => readStoredAuction());
  const [customBid, setCustomBid] = useState("");
  const [chatMessages, setChatMessages] = useState(() => createInitialChat());
  const [chatInput, setChatInput] = useState("");
  const [mediaStream, setMediaStream] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [liveReportMenuOpen, setLiveReportMenuOpen] = useState(false);
  const [chatReportMenuFor, setChatReportMenuFor] = useState(null);
  const [volume, setVolume] = useState(() => {
    if (typeof window === "undefined") return 1;
    const stored = window.localStorage.getItem("project-g-auction-volume");
    if (!stored) return 1;
    const parsed = Number(stored);
    return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 1) : 1;
  });
  const videoRef = useRef(null);
  const [nowTs, setNowTs] = useState(Date.now());

  const viewerId = user?.id || user?.email || user?.username || "invitado";
  const viewerName = user?.nombre || user?.username || user?.email || "Invitado";
  const viewerSessionId = useMemo(() => {
    if (user?.id) return `user-${user.id}`;
    try {
      if (typeof window === "undefined") {
        return `anon-${Math.random().toString(36).slice(2)}`;
      }
      let stored = window.localStorage.getItem(VIEWER_SESSION_KEY);
      if (!stored) {
        stored = `anon-${Math.random().toString(36).slice(2)}-${Date.now()}`;
        window.localStorage.setItem(VIEWER_SESSION_KEY, stored);
      }
      return stored;
    } catch (error) {
      console.warn("No se pudo inicializar el identificador de espectador", error);
      return `anon-${Math.random().toString(36).slice(2)}`;
    }
  }, [user?.id]);
  const requireLogin = !user;

  const announce = useCallback((message) => {
    setChatMessages((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), author: "Sistema", message, timestamp: new Date() },
    ]);
  }, []);

  const stopMediaStream = useCallback(() => {
    setMediaStream((current) => {
      current?.getTracks?.().forEach((track) => track.stop());
      return null;
    });
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (mediaStream) {
      video.srcObject = mediaStream;
      return () => {
        video.srcObject = null;
      };
    }
    video.srcObject = null;
  }, [mediaStream]);

  const syncAuctionFromStorage = useCallback(() => {
    const stored = readStoredAuction();
    setAuction((current) => {
      if (!stored && !current) return current;
      if (!stored) return null;
      if (!current) return stored;
      const storedTs = stored.updatedAt ? stored.updatedAt.getTime() : 0;
      const currentTs = current.updatedAt ? current.updatedAt.getTime() : 0;
      if (storedTs > currentTs) return stored;
      return current;
    });
  }, []);

  useEffect(() => {
    syncAuctionFromStorage();
    if (typeof window === "undefined") return undefined;
    const handleStorage = (event) => {
      if (event.key === AUCTION_STORAGE_KEY) {
        syncAuctionFromStorage();
      }
    };
    window.addEventListener("storage", handleStorage);
    const focusHandler = () => syncAuctionFromStorage();
    window.addEventListener("focus", focusHandler);
    const interval = window.setInterval(syncAuctionFromStorage, 4000);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", focusHandler);
      window.clearInterval(interval);
    };
  }, [syncAuctionFromStorage]);

  useEffect(() => {
    if (!auction) return undefined;
    const interval = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [auction?.endsAt, auction?.currentBid]);

  useEffect(() => {
    if (auction) return;
    stopMediaStream();
    setShowSetup(false);
    setCustomBid("");
  }, [auction, stopMediaStream]);

  const startMediaBroadcast = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      announce("Tu navegador no soporta compartir pantalla o cámara.");
      return null;
    }
    try {
      stopMediaStream();
      let newStream;
      if (setup.streamMode === "screen") {
        newStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      } else {
        newStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }
      setMediaStream(newStream);
      return newStream;
    } catch (error) {
      announce("No se pudo iniciar la transmisión. Revisa los permisos del navegador.");
      return null;
    }
  }, [setup.streamMode, stopMediaStream, announce]);

  const quickBidOptions = useMemo(() => {
    if (!auction) return [];
    return Array.from({ length: 5 }, (_, idx) => Math.round(auction.currentBid + auction.increment * (idx + 1)));
  }, [auction]);

  const registerViewer = useCallback(() => {
    setAuction((prev) => {
      if (!prev) return prev;
      const entries = Array.isArray(prev.viewerEntries) ? prev.viewerEntries : [];
      if (entries.some((entry) => entry.id === viewerSessionId)) return prev;
      const updatedEntries = [...entries, { id: viewerSessionId, name: viewerName }];
      const updated = { ...prev, viewerEntries: updatedEntries, viewers: updatedEntries.length };
      persistStoredAuction(updated);
      return updated;
    });
  }, [viewerSessionId, viewerName]);

  const unregisterViewer = useCallback(() => {
    setAuction((prev) => {
      if (!prev || !Array.isArray(prev.viewerEntries)) return prev;
      const remaining = prev.viewerEntries.filter((entry) => entry.id !== viewerSessionId);
      if (remaining.length === prev.viewerEntries.length) return prev;
      const updated = { ...prev, viewerEntries: remaining, viewers: remaining.length };
      persistStoredAuction(updated);
      return updated;
    });
  }, [viewerSessionId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
  }, [volume, mediaStream]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("project-g-auction-volume", String(volume));
  }, [volume]);

  const activeAuctionKey = auction ? `${auction.hostId || "anon"}-${auction.startedAt?.getTime() || 0}` : null;

  useEffect(() => {
    if (!activeAuctionKey || !auction) return;
    registerViewer();
    const handleBeforeUnload = () => unregisterViewer();
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      unregisterViewer();
    };
  }, [activeAuctionKey, auction ? true : false, registerViewer, unregisterViewer]);

  const isHost = Boolean(auction && auction.hostId === viewerId);
  const foreignAuction = Boolean(auction && !isHost);
  const showBiddingControls = Boolean(auction && !isHost);
  const viewerCount = useMemo(() => {
    if (!auction) return 0;
    if (Array.isArray(auction.viewerEntries)) return auction.viewerEntries.length;
    return Number(auction.viewers || 0);
  }, [auction]);

  const isExpired = useMemo(() => {
    if (!auction?.endsAt) return false;
    return auction.endsAt.getTime() <= nowTs;
  }, [auction?.endsAt, nowTs]);

  const toggleSetup = () => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    setShowSetup((prev) => !prev);
  };

  const handleSetupChange = (field, value) => {
    setSetup((prev) => {
      if (field === "duration") {
        const safeValue = Math.max(0.25, Math.min(5, Number(value) || 0));
        return { ...prev, duration: safeValue };
      }
      if (field === "startAmount" || field === "increment") {
        const safeValue = Math.max(1000, Number(value) || 0);
        return { ...prev, [field]: safeValue };
      }
      return { ...prev, [field]: value };
    });
  };

  const startAuction = async () => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    if (auction && !isHost) return;
    if (isStarting) return;
    setIsStarting(true);
    try {
      const stream = await startMediaBroadcast();
      if (!stream) return;
      const durationHours = Math.min(5, Math.max(0.25, Number(setup.duration) || 0));
      const payload = {
        host: viewerName,
        hostId: viewerId,
        streamMode: setup.streamMode,
        startAmount: Math.max(1000, Number(setup.startAmount) || 0),
        increment: Math.max(500, Number(setup.increment) || 0),
        duration: durationHours,
      };
      const auctionData = {
        ...payload,
        startedAt: new Date(),
        endsAt: new Date(Date.now() + durationHours * 60 * 60 * 1000),
        currentBid: payload.startAmount,
        bids: [],
        viewerEntries: [{ id: viewerSessionId, name: viewerName }],
        viewers: 1,
        updatedAt: new Date(),
      };
      setAuction(auctionData);
      persistStoredAuction(auctionData);
      setShowSetup(false);
      announce(`${viewerName} inició una subasta en vivo con inicio en ${currencyFormatter.format(payload.startAmount)}.`);
    } finally {
      setIsStarting(false);
    }
  };

  const finishAuction = () => {
    if (!auction || !isHost) return;
    const hasBids = auction.bids && auction.bids.length > 0;
    if (hasBids) {
      const gross = Number(auction.currentBid || 0);
      const fee = Math.round(gross * 0.05);
      const net = Math.max(0, gross - fee);
      const currentWallet = readWalletBalance();
      const updatedWallet = currentWallet + net;
      persistWalletBalance(updatedWallet);
      announce(`Subasta cerrada en ${currencyFormatter.format(gross)}. Se acreditan ${currencyFormatter.format(net)} (5% de comisión).`);
    } else {
      announce("Subasta cerrada sin pujas, no se acreditan fondos.");
    }
    persistStoredAuction(null);
    setAuction(null);
  };

  const placeBid = (amount) => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    setAuction((prev) => {
      if (!prev) return prev;
      const parsed = Math.round(Number(amount) || 0);
      if (!parsed || parsed < prev.currentBid + prev.increment) return prev;
      const bidRecord = {
        id: Date.now() + Math.random(),
        bidder: viewerName,
        bidderId: viewerId,
        amount: parsed,
        timestamp: new Date(),
      };
      const updated = {
        ...prev,
        currentBid: parsed,
        bids: [bidRecord, ...prev.bids].slice(0, 20),
        updatedAt: new Date(),
      };
      persistStoredAuction(updated);
      announce(`${viewerName} subió la puja a ${currencyFormatter.format(parsed)}.`);
      return updated;
    });
    setCustomBid("");
  };

  const reportLiveStream = (reason) => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    window.alert("Reporte anónimo enviado. Gracias por avisarnos.");
  };

  const reportChatMessage = (message, reason) => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    window.alert("Reporte anónimo enviado. Revisaremos el chat.");
  };

  const handleLiveReportSelect = (reason) => {
    reportLiveStream(reason);
    setLiveReportMenuOpen(false);
  };

  const handleChatReportSelect = (message, reason) => {
    reportChatMessage(message, reason);
    setChatReportMenuFor(null);
  };

  const handleChatSubmit = (event) => {
    event.preventDefault();
    if (!chatInput.trim()) return;
    if (requireLogin) {
      navigate("/login");
      return;
    }
    setChatMessages((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), author: viewerName, message: chatInput.trim(), timestamp: new Date() },
    ]);
    setChatInput("");
  };

  const liveEndsIn = useMemo(() => {
    if (!auction?.endsAt) return "";
    const diffMs = auction.endsAt.getTime() - nowTs;
    if (diffMs <= 0) return "Cerrada";
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
    return `${hours}h ${minutes}m restantes`;
  }, [auction?.endsAt, auction?.currentBid, nowTs]);

  return (
    <div className="max-w-6xl mx-auto py-10 px-4 space-y-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">Subasta en línea</p>
          <h1 className="text-3xl font-semibold text-slate-900">Transmite y recibe pujas en vivo</h1>
          <p className="text-sm text-slate-500 max-w-2xl">
            Organiza subastas en directo para tus ítems o servicios gamer, comparte pantalla o cámara y permite que la comunidad participe con incrementos guiados.
          </p>
          {requireLogin && (
            <p className="text-xs text-rose-500 mt-2">
              Debes iniciar sesión para crear o participar como anfitrión. <Link to="/login" className="underline">Ir a login</Link>
            </p>
          )}
          {foreignAuction && auction && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700">
              Subasta activa conducida por <span className="font-semibold text-emerald-900">{auction.host}</span>. Puedes pujar en cuanto entres al panel inferior.
            </div>
          )}
          {isHost && auction && (
            <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-700">
              Estás transmitiendo como anfitrión. Los demás usuarios verán tu subasta en cuanto ingresen.
            </div>
          )}
        </div>
          <div className="flex items-center gap-3">
            {auction ? (
              <span className="inline-flex items-center rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 text-xs font-semibold">
                Subasta activa
              </span>
            ) : (
            <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-600 px-3 py-1 text-xs font-semibold">
              Sin subasta activa
            </span>
          )}
          {auction && isHost && (
            <button
              type="button"
              onClick={finishAuction}
              className="inline-flex items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-500 transition-colors"
            >
              Finalizar subasta
            </button>
          )}
          <button
            type="button"
            onClick={toggleSetup}
            disabled={isStarting || foreignAuction}
            className={[
              "inline-flex items-center rounded-xl px-6 py-3 text-sm font-semibold shadow-sm transition-colors",
              isStarting || foreignAuction
                ? "bg-slate-500/60 text-white cursor-not-allowed"
                : "bg-indigo-600 text-white hover:bg-indigo-500",
            ].join(" ")}
          >
            {auction ? (isHost ? "Configurar transmisión" : "Subasta en curso") : isStarting ? "Iniciando..." : "Iniciar subasta"}
          </button>
        </div>
      </header>

      {showSetup && (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold text-slate-900">Configurar transmisión</h2>
            <p className="text-sm text-slate-500">Elige cómo quieres mostrarte y define las reglas básicas antes de salir al aire.</p>
            {requireLogin && <p className="text-xs text-rose-500">Inicia sesión para continuar.</p>}
            {foreignAuction && !isHost && (
              <p className="text-xs text-rose-500">Solo el anfitrión actual puede editar la transmisión.</p>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { mode: "screen", title: "Compartir pantalla", description: "Ideal para mostrar gameplay o inventarios." },
              { mode: "camera", title: "Compartir cámara", description: "Conecta con tu audiencia cara a cara." },
            ].map((option) => (
              <button
                key={option.mode}
                type="button"
                onClick={() => handleSetupChange("streamMode", option.mode)}
                className={[
                  "border rounded-2xl p-4 text-left transition-colors",
                  setup.streamMode === option.mode
                    ? "border-indigo-400 bg-indigo-50"
                    : "border-slate-200 hover:border-indigo-200",
                ].join(" ")}
              >
                <p className="font-semibold text-slate-900">{option.title}</p>
                <p className="text-sm text-slate-500">{option.description}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Inicio de la puja</label>
              <input
                type="number"
                min={1000}
                value={setup.startAmount}
                onChange={(e) => handleSetupChange("startAmount", e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-400 mt-1">Valor en CLP desde donde arranca la subasta.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Incremento mínimo</label>
              <input
                type="number"
                min={500}
                value={setup.increment}
                onChange={(e) => handleSetupChange("increment", e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-400 mt-1">Determina el salto entre cada puja.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Duración (horas)</label>
              <input
                type="number"
                min={0.25}
                max={5}
                step={0.25}
                value={setup.duration}
                onChange={(e) => handleSetupChange("duration", e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-400 mt-1">Máximo permitido: 5 horas.</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              Compartirás {setup.streamMode === "screen" ? "tu pantalla" : "tu cámara"} durante {setup.duration} horas o hasta que cierres la subasta manualmente.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowSetup(false);
                  setSetup(defaultSetup);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isStarting || foreignAuction}
                onClick={startAuction}
                className={[
                  "px-5 py-2 rounded-xl font-semibold",
                  isStarting || foreignAuction
                    ? "bg-slate-500/60 text-white cursor-not-allowed"
                    : "bg-indigo-600 text-white hover:bg-indigo-500",
                ].join(" ")}
              >
                {isStarting ? "Iniciando..." : "Comenzar transmisión"}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6">
            {auction ? (
              <>
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs uppercase font-semibold tracking-wider text-emerald-500">Subasta en progreso</p>
                    <h2 className="text-2xl font-semibold text-slate-900">
                      {auction.host} {auction.streamMode === "screen" ? "está compartiendo pantalla" : "está en cámara"}
                    </h2>
                    <p className="text-sm text-slate-500">{liveEndsIn}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-500">Puja actual</p>
                    <p className="text-3xl font-semibold text-slate-900">{currencyFormatter.format(auction.currentBid)} CLP</p>
                    <p className="text-xs text-slate-400">Incrementos de {currencyFormatter.format(auction.increment)}</p>
                  </div>
                </div>
                <div className="mt-6">
                  <div className="relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center">
                    {mediaStream && isHost ? (
                      <>
                        <video ref={videoRef} autoPlay muted={isHost} playsInline className="h-full w-full object-cover" />
                        <div className="absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white">
                          En vivo
                        </div>
                        <div className="absolute bottom-3 left-3 text-xs text-white/80 bg-black/40 rounded-full px-3 py-1">
                          {auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando cámara"}
                        </div>
                      </>
                    ) : (
                      <div className="text-center px-6">
                        <p className="text-sm uppercase tracking-wide text-slate-400 mb-2">
                          {isHost ? "Activa la transmisión" : "Transmisión en curso"}
                        </p>
                        <p className="text-xl font-semibold">
                          {auction.streamMode === "screen" ? "Compartir pantalla" : "Mostrar cámara"}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">
                          {isHost
                            ? "Autoriza al navegador para compartir tu contenido en vivo."
                            : "El anfitrión está transmitiendo desde su dispositivo."}
                        </p>
                      </div>
                    )}
                    <div className="absolute top-3 right-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold">
                      {viewerCount} espectadores
                    </div>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
                  <span className="font-semibold">Volumen</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="flex-1 h-1 rounded-full accent-indigo-600"
                  />
                  <span className="w-10 text-right text-slate-600">{Math.round(volume * 100)}%</span>
                </div>
                <div className="mt-3 flex justify-end">
                  <div className="relative">
                      <button
                        type="button"
                        onClick={() => setLiveReportMenuOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <span className="text-lg leading-none">⋯</span>
                        Reportar en vivo
                      </button>
                      {liveReportMenuOpen && (
                        <div className="absolute right-0 mt-2 w-48 rounded-xl border border-rose-100 bg-white shadow-lg z-10">
                          {LIVE_REPORT_REASONS.map((option) => (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => handleLiveReportSelect(option.label)}
                              className="w-full text-left px-4 py-2 text-xs text-slate-600 hover:bg-rose-50"
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-6">
                  {showBiddingControls ? (
                    <>
                      <p className="text-sm font-semibold text-slate-700 mb-3">Pujar al instante</p>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {quickBidOptions.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => placeBid(value)}
                            disabled={requireLogin}
                            className={[
                              "rounded-xl border px-3 py-2 text-sm font-semibold",
                              requireLogin
                                ? "border-slate-200 text-slate-400 cursor-not-allowed"
                                : "border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100",
                            ].join(" ")}
                          >
                            {currencyFormatter.format(value)}
                          </button>
                        ))}
                      </div>
                      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                        <input
                          type="number"
                          placeholder="Ingresa tu oferta"
                          value={customBid}
                          onChange={(e) => setCustomBid(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => customBid && placeBid(customBid)}
                          disabled={requireLogin}
                          className={[
                            "rounded-xl px-5 py-2 text-white font-semibold",
                            requireLogin ? "bg-slate-400 cursor-not-allowed" : "bg-emerald-500 hover:bg-emerald-400",
                          ].join(" ")}
                        >
                          Enviar puja
                        </button>
                      </div>
                      {requireLogin && (
                        <p className="text-xs text-rose-500 mt-1">Debes iniciar sesión para pujar.</p>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      Eres el anfitrión de esta subasta. Espera las pujas de la comunidad mientras continúas transmitiendo.
                    </div>
                  )}
                </div>
                <div className="mt-6">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-semibold text-slate-700">Historial de pujas</p>
                    <p className="text-xs text-slate-400">Últimas {auction.bids.length} pujas · Actualizado en tiempo real</p>
                  </div>
                  {auction.bids.length === 0 ? (
                    <p className="text-sm text-slate-500">Aún no hay pujas. Sé el primero en participar.</p>
                  ) : (
                    <ul className="space-y-3">
                      {auction.bids.map((bid) => (
                        <li
                          key={bid.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-2 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">{bid.bidder}</p>
                            <p className="text-xs text-slate-400">
                              {bid.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}
                            </p>
                          </div>
                          <p className="text-base font-semibold text-slate-900">{currencyFormatter.format(bid.amount)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-14 px-6">
                <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide mb-2">No hay subastas en vivo</p>
                <h2 className="text-2xl font-semibold mb-3">Crea una sala y recibe pujas en minutos</h2>
                <p className="text-sm text-slate-500 mb-6">Cuando inicies una subasta, aquí verás la transmisión, el progreso en CLP y el historial actualizado.</p>
                <button
                  type="button"
                  onClick={toggleSetup}
                  className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  Configurar mi primera subasta
                </button>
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
              {chatMessages.map((message) => (
                <div key={message.id} className="rounded-2xl bg-slate-50 px-3 py-2 relative">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-600">{message.author}</span>
                      <span>{message.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setChatReportMenuFor((prev) => (prev === message.id ? null : message.id))}
                        className="text-slate-400 hover:text-rose-500 px-2 py-1 rounded-full text-sm"
                        aria-label={`Reportar a ${message.author}`}
                      >
                        ⋯
                      </button>
                      {chatReportMenuFor === message.id && (
                        <div className="absolute right-0 mt-1 w-44 rounded-lg border border-rose-100 bg-white shadow-lg z-10">
                          {CHAT_REPORT_REASONS.map((option) => (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => handleChatReportSelect(message, option.label)}
                              className="w-full text-left px-3 py-2 text-xs text-slate-600 hover:bg-rose-50"
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-slate-700">{message.message}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleChatSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                placeholder="Escribe en el chat"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
      </section>
    </div>
  );
}
