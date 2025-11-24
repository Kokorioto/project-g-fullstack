import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  closeAuction as closeAuctionApi,
  enterAuctionView,
  leaveAuctionView,
  listAuctions,
  placeBid as placeBidApi,
  setAuctionPreview as setAuctionPreviewApi,
  startAuction as startAuctionApi,
} from "../services/api";
import apiClient from "../services/api";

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
    previewImage: raw.preview_image || raw.previewImage || null,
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
  {
    id: 2,
    author: "Moderador",
    message: "Recuerda respetar el incremento mínimo y mantener el chat cordial.",
    timestamp: new Date(),
  },
];

const reportReasons = ["Contenido inapropiado", "Insultos / acoso", "Spam / autopromoción", "Otro"];

const getStoredPreview = (auctionId) => {
  if (typeof window === "undefined" || !auctionId) return null;
  try {
    return window.localStorage.getItem(`auction-preview-${auctionId}`);
  } catch {
    return null;
  }
};

const storePreview = (auctionId, value) => {
  if (typeof window === "undefined" || !auctionId || !value) return;
  try {
    window.localStorage.setItem(`auction-preview-${auctionId}`, value);
  } catch {
    /* ignore */
  }
};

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
  const { user, token } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const videoRef = useRef(null);

  const [setup, setSetup] = useState(defaultSetup);
  const [auction, setAuction] = useState(null);
  const [chatMessages, setChatMessages] = useState(initialChat);
  const [chatInput, setChatInput] = useState("");
  const [customBid, setCustomBid] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stream, setStream] = useState(null);
  const [streamError, setStreamError] = useState("");
  const [previewImage, setPreviewImage] = useState(null);
  const [isStreamMuted, setIsStreamMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [isStreamLoading, setIsStreamLoading] = useState(false);
  const [hasTriedStream, setHasTriedStream] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [wsReady, setWsReady] = useState(false);
  const [confirmingBid, setConfirmingBid] = useState(null);
  const [chatReportOpenId, setChatReportOpenId] = useState(null);
  const [streamReportOpen, setStreamReportOpen] = useState(false);

  const wsRef = useRef(null);
  const peersRef = useRef(new Map());

  const viewerName = user?.nombre || user?.username || user?.email || "Invitado";
  const viewerId = user?.id || viewerName;
  const requireLogin = !user;
  const isHost = !!auction && auction.hostId === viewerId;

  const buildWsUrl = () => {
    const base = apiClient.defaults.baseURL || "http://localhost:3001/api";
    try {
      const url = new URL(base);
      url.pathname = "/ws";
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      if (token) url.searchParams.set("token", token);
      return url.toString();
    } catch {
      return null;
    }
  };

  const sendWs = (payload) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    try {
      wsRef.current.send(JSON.stringify(payload));
    } catch {}
  };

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
  useEffect(() => {
    if (!token) return;
    const url = buildWsUrl();
    if (!url) return;
    const ws = new WebSocket(url);
    wsRef.current = ws;
    ws.onopen = () => setWsReady(true);
    ws.onclose = () => setWsReady(false);
    ws.onerror = () => setWsReady(false);
    ws.onmessage = (event) => {
      let msg = null;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      const { type } = msg || {};
      if (!type) return;
      switch (type) {
        case "auction:viewer_joined":
          if (isHost && auction?.id && msg.viewerId) {
            createPeerForViewer(msg.viewerId);
          }
          break;
        case "auction:offer":
          if (!isHost && msg.sdp) {
            handleOfferFromHost(msg);
          }
          break;
        case "auction:answer":
          if (isHost && msg.sdp && msg.from) {
            const pcAns = peersRef.current.get(String(msg.from));
            if (pcAns) pcAns.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
          }
          break;
        case "auction:ice":
          handleRemoteIce(msg);
          break;
        default:
          break;
      }
    };
    return () => {
      setWsReady(false);
      ws.close();
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
    };
  }, [token, isHost, auction?.id]);

  useEffect(() => {
    if (!auction?.id) return;
    const storedPreview = getStoredPreview(auction.id);
    setPreviewImage(auction.previewImage || storedPreview || null);
  }, [auction?.id, auction?.previewImage]);

  const displayStream = isHost ? stream : remoteStream;

  useEffect(() => {
    if (!videoRef.current) return;
    if (videoRef.current.srcObject !== displayStream) {
      videoRef.current.srcObject = displayStream || null;
    }
    const shouldMute = isHost ? isStreamMuted : false;
    const targetVolume = isHost ? (isStreamMuted ? 0 : volume) : volume;
    videoRef.current.muted = shouldMute;
    videoRef.current.volume = targetVolume;
    if (displayStream) {
      videoRef.current.play().catch(() => {});
    }
  }, [isStreamMuted, volume, displayStream, isHost]);

  useEffect(
    () => () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
    [stream]
  );

  useEffect(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    setRemoteStream(null);
  }, [auction?.id]);

  const stopStream = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
    setIsStreamLoading(false);
  };
  const createPeerForViewer = async (viewerId) => {
    if (!auction?.id || !stream) return null;
    const id = String(viewerId);
    if (peersRef.current.has(id)) return peersRef.current.get(id);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendWs({ type: "auction:ice", auctionId: auction.id, targetId: id, candidate: e.candidate });
      }
    };
    peersRef.current.set(id, pc);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendWs({ type: "auction:offer", auctionId: auction.id, targetId: id, sdp: offer });
    } catch (err) {
      console.warn("No se pudo crear oferta WebRTC", err);
    }
    return pc;
  };

  const handleOfferFromHost = async (msg) => {
    if (!auction?.id || isHost) return;
    const pcId = "host";
    let pc = peersRef.current.get(pcId);
    if (!pc) {
      pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({ type: "auction:ice", auctionId: auction.id, targetId: "host", candidate: e.candidate });
        }
      };
      pc.ontrack = (event) => {
        const [remote] = event.streams;
        if (remote) {
          setRemoteStream(remote);
        } else if (event.track) {
          setRemoteStream(new MediaStream([event.track]));
        }
      };
      peersRef.current.set(pcId, pc);
    }
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendWs({ type: "auction:answer", auctionId: auction.id, targetId: msg.from || "host", sdp: answer });
    } catch (err) {
      console.warn("No se pudo responder oferta WebRTC", err);
    }
  };

  const handleRemoteIce = (msg) => {
    const target = isHost ? String(msg.from) : "host";
    const pc = peersRef.current.get(target);
    if (!pc || !msg.candidate) return;
    try {
      pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    } catch (err) {
      console.warn("No se pudo agregar ICE", err);
    }
  };

  const capturePreview = async (sendToApi = false) => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;
    const canvas = document.createElement("canvas");
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    setPreviewImage(dataUrl);
    if (auction?.id) {
      setAuction((prev) => (prev ? { ...prev, previewImage: dataUrl } : prev));
      storePreview(auction.id, dataUrl);
      if (sendToApi) {
        try {
          await setAuctionPreviewApi(auction.id, dataUrl);
        } catch (err) {
          console.warn("No se pudo enviar la previsualización de la subasta", err?.message || err);
        }
      }
    }
    return dataUrl;
  };

  const startLocalStream = async (mode = setup.streamMode) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setStreamError("Tu navegador no soporta compartir pantalla o cámara.");
      throw new Error("No hay soporte de captura multimedia.");
    }
    setIsStreamLoading(true);
    setStreamError("");
    try {
      const constraints = { video: true, audio: true };
      const mediaStream =
        mode === "camera"
          ? await navigator.mediaDevices.getUserMedia(constraints)
          : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });

      stopStream();
      setStream(mediaStream);
      setHasTriedStream(true);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.muted = true;
        videoRef.current.volume = 0;
        videoRef.current.play().catch(() => {});
      }
      setSetup((prev) => ({ ...prev, streamMode: mode }));
      setAuction((prev) => (prev ? { ...prev, streamMode: mode } : prev));
      setTimeout(() => capturePreview(true), 200);
    } catch (err) {
      setStreamError(err?.message || "No pudimos iniciar la transmisión.");
      throw err;
    } finally {
      setIsStreamLoading(false);
    }
  };

  useEffect(() => {
    if (!auction || !isHost) return;
    if (stream || isStreamLoading) return;
    if (!hasTriedStream) {
      startLocalStream(auction.streamMode || setup.streamMode).catch(() => {});
    }
  }, [auction, isHost, stream, isStreamLoading, hasTriedStream, setup.streamMode]);

  useEffect(() => {
    if (!wsReady || !auction?.id) return;
    const role = isHost ? "host" : "viewer";
    sendWs({ type: "auction:join", auctionId: auction.id, role });
  }, [wsReady, auction?.id, isHost]);
  const startAuction = async () => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    if (auction && auction.hostId === viewerId) return;
    setIsStarting(true);
    try {
      const durationHours = Math.min(5, Math.max(0.25, Number(setup.duration) || 0));
      if (!stream) {
        await startLocalStream(setup.streamMode);
      }
      const snapshot = await capturePreview();
      const payload = {
        start_amount: Math.max(1000, Number(setup.startAmount) || 0),
        increment: Math.max(500, Number(setup.increment) || 0),
        duration_hours: durationHours,
        stream_mode: setup.streamMode,
        preview_image: snapshot || null,
      };
      const { data } = await startAuctionApi(payload);
      const nextAuction = adaptAuction(data.auction || data);
      setAuction(nextAuction);
      setHasTriedStream(false);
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
      addToast(err?.response?.data?.message || "No se pudo iniciar la subasta", "error");
    } finally {
      setIsStarting(false);
    }
  };

  const finishAuction = async () => {
    if (!auction || auction.hostId !== viewerId) return;
    setIsFinishing(true);
    try {
      if (auction.id) await closeAuctionApi(auction.id);
      stopStream();
      setAuction(null);
      setChatMessages((prev) => [
        ...prev,
        { id: Date.now(), author: "Sistema", message: "Subasta cerrada.", timestamp: new Date() },
      ]);
    } catch (err) {
      addToast(err?.response?.data?.message || "No se pudo cerrar la subasta", "error");
    } finally {
      setIsFinishing(false);
    }
  };

  const placeBid = (amount) => {
    if (requireLogin) {
      navigate("/login");
      return;
    }
    if (!auction || isHost) return;
    const parsed = Math.round(Number(amount) || 0);
    if (!parsed || parsed < auction.currentBid + auction.increment) {
      addToast("La puja debe ser mayor o igual al mínimo permitido.", "warning");
      return;
    }
    setConfirmingBid(parsed);
  };

  const submitBid = async (parsed) => {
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
      addToast(`Puja enviada: ${currencyFormatter.format(parsed)}`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || "No se pudo registrar la puja", "error");
    }
    setConfirmingBid(null);
  };

  const quickBids = useMemo(() => {
    if (!auction) return [];
    return Array.from({ length: 4 }, (_, idx) =>
      Math.round((auction.currentBid || 0) + (auction.increment || 0) * (idx + 1))
    );
  }, [auction]);

  const handleVolumeDown = () => {
    setIsStreamMuted(false);
    setVolume((prev) => Math.max(0, Math.round((prev - 0.2) * 100) / 100));
  };

  const handleReport = (context) => {
    addToast(`Reporte enviado: ${context}`, "info");
    setChatReportOpenId(null);
    setStreamReportOpen(false);
  };

  const livePlaceholder =
    auction?.streamMode === "camera"
      ? "El anfitrión está usando su cámara en directo."
      : "El anfitrión está compartiendo su pantalla en directo.";

  useEffect(() => {
    if (!auction?.id) return;
    if (isHost) return;
    let active = true;
    enterAuctionView(auction.id)
      .then((res) => {
        const count = res?.data?.viewer_count;
        if (Number.isFinite(count)) {
          setAuction((prev) => (prev ? { ...prev, viewerCount: count } : prev));
        }
      })
      .catch(() => {});
    return () => {
      if (active)
        leaveAuctionView(auction.id)
          .then((res) => {
            const count = res?.data?.viewer_count;
            if (Number.isFinite(count)) {
              setAuction((prev) => (prev ? { ...prev, viewerCount: count } : prev));
            }
          })
          .catch(() => {});
      active = false;
    };
  }, [auction?.id, isHost]);

  useEffect(() => {
    if (!isHost || !stream || !auction?.id) return;
    const id = setInterval(() => {
      capturePreview(true);
    }, 4000);
    return () => clearInterval(id);
  }, [isHost, stream, auction?.id]);
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">Subasta en línea</p>
        <h1 className="text-3xl font-semibold text-slate-900">Transmite y recibe pujas en vivo</h1>
        <p className="text-sm text-slate-600">
          Organiza subastas en directo para tus ítems o servicios gamer y permite que la comunidad participe con
          incrementos guiados.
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
                  <p className="text-3xl font-semibold text-slate-900">
                    {currencyFormatter.format(auction.currentBid)} CLP
                  </p>
                  <p className="text-xs text-slate-400">Incrementos de {currencyFormatter.format(auction.increment)}</p>
                </div>
              </div>

              <div className="mt-6 relative">
                <div className="relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center">
                  {displayStream ? (
                    <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
                  ) : previewImage ? (
                    <img src={previewImage} alt="Vista previa de la subasta" className="h-full w-full object-cover" />
                  ) : (
                    <div className="text-sm text-center px-6">{livePlaceholder}</div>
                  )}
                  <div className="absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white">
                    En vivo · {auction.viewerCount || 0} viendo
                  </div>
                  <div className="absolute bottom-3 left-3 text-xs text-white/80 bg-black/40 rounded-full px-3 py-1">
                    {auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando cámara"}
                  </div>
                  <div className="absolute top-3 right-3">
                    <button
                      type="button"
                      onClick={() => setStreamReportOpen((p) => !p)}
                      className="rounded-full bg-black/60 text-white px-3 py-1 text-xs font-semibold hover:bg-black/80"
                    >
                      ⋯ Reportar
                    </button>
                    {streamReportOpen && (
                      <div className="absolute right-0 mt-2 w-48 rounded-lg bg-white border shadow-lg z-20">
                        {reportReasons.map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            onClick={() => handleReport(`Stream: ${reason}`)}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            {reason}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {streamError && <p className="text-sm text-rose-600 mt-2">{streamError}</p>}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="font-semibold">Volumen</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isStreamMuted ? 0 : volume}
                  onChange={(e) => {
                    setIsStreamMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  className="flex-1 h-1 rounded-full accent-indigo-600"
                />
                <span className="w-12 text-right text-slate-600">
                  {Math.round((isStreamMuted ? 0 : volume) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleVolumeDown}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Bajar volumen
                </button>
                <button
                  type="button"
                  onClick={() => setIsStreamMuted((prev) => !prev)}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {isStreamMuted ? "Reactivar audio" : "Silenciar"}
                </button>
                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() => startLocalStream("screen")}
                      disabled={isStreamLoading}
                      className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      Cambiar a pantalla
                    </button>
                    <button
                      type="button"
                      onClick={() => startLocalStream("camera")}
                      disabled={isStreamLoading}
                      className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      Cambiar a cámara
                    </button>
                  </>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-3">
                {user && !isHost ? (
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
                ) : !user ? (
                  <p className="text-sm text-rose-500">Debes iniciar sesión para pujar.</p>
                ) : (
                  <p className="text-sm text-slate-500">Eres el anfitrión, solo los espectadores pueden pujar.</p>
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
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setChatReportOpenId((prev) => (prev === msg.id ? null : msg.id))}
                          className="rounded-full px-2 py-1 hover:text-rose-500"
                          aria-label={`Reportar a ${msg.author}`}
                        >
                          ⋯
                        </button>
                        {chatReportOpenId === msg.id && (
                          <div className="absolute right-0 mt-1 w-44 rounded-lg border border-rose-100 bg-white shadow-lg z-10">
                            {reportReasons.map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => handleReport(`Chat (${msg.author}): ${reason}`)}
                                className="w-full text-left px-3 py-2 text-xs text-slate-600 hover:bg-rose-50"
                              >
                                {reason}
                              </button>
                            ))}
                          </div>
                        )}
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
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={startAuction}
              disabled={isStarting}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {isStarting ? "Iniciando..." : "Iniciar subasta"}
            </button>
            <button
              type="button"
              onClick={() => startLocalStream(setup.streamMode)}
              disabled={isStreamLoading}
              className="rounded-xl bg-slate-100 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
            >
              Probar {setup.streamMode === "screen" ? "pantalla" : "cámara"}
            </button>
            <Link to="/planes" className="text-sm font-semibold text-slate-600 hover:text-slate-800">
              Conoce cómo mejorar tus subastas →
            </Link>
          </div>
          {streamError && <p className="text-sm text-rose-600">{streamError}</p>}
          {stream && (
            <div className="mt-4 relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              <div className="absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white">
                Vista previa
              </div>
            </div>
          )}
        </div>
      )}

      {confirmingBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Confirmar puja</h3>
            <p className="text-sm text-slate-600">
              Vas a ofertar {currencyFormatter.format(confirmingBid)}. ¿Deseas continuar?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => setConfirmingBid(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500"
                onClick={() => submitBid(confirmingBid)}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
