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
  getAuction as getAuctionApi,
  // INICIO CAMBIO CHAT SUBASTA -> POLLING COMO CHAT DE Ã“RDENES
  listAuctionMessages,
  sendAuctionMessage,
  // FIN CAMBIO CHAT SUBASTA -> POLLING COMO CHAT DE Ã“RDENES
} from "../services/api";
import apiClient from "../services/api";
import PriceBreakdownPreview from "../components/PriceBreakdownPreview.jsx";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const defaultSetup = {
  title: "",
  startAmount: 25000,
  increment: 5000,
  duration: 60, // minutos
  streamMode: "screen",
};

const CHAT_HISTORY_PREFIX = "auction-chat-history-";
const STREAM_STATE_KEY = "auction-stream-state";

// RESTAURAR ENMASCARAMIENTO USUARIO EN PUJAS
const maskIdentity = (value = "") => {
  const raw = String(value || "").trim();
  if (!raw) return "##";
  const visible = raw.slice(0, 2);
  const masked = "#".repeat(Math.max(raw.length - 2, 2));
  return `${visible}${masked}`;
};

const adaptAuction = (raw) => {
  if (!raw) return null;
  return {
    id: raw.id,
    host: raw.host_name || raw.host || "Subastador",
    hostId: raw.host_id || raw.hostId,
    title: raw.title || raw.titulo || null,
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
          bidderId: b.bidder_id || b.bidderId || b.userId || null,
          bidderMasked:
            b.bidder_masked ||
            maskIdentity(b.bidder || b.bidder_name || b.user || b.user_name || b.username || "Participante"),
          bidder:
            b.bidder_masked ||
            maskIdentity(b.bidder || b.bidder_name || b.user || b.user_name || b.username || "Participante"),
        }))
      : [],
  };
};

const initialChat = [
  { id: 1, author: "Sistema", message: "La sala de subastas esta lista para comenzar.", timestamp: new Date() },
  {
    id: 2,
    author: "Moderador",
    message: "Recuerda respetar el incremento mi­nimo y mantener el chat cordial.",
    timestamp: new Date(),
  },
];

const reportReasons = ["Contenido inapropiado", "Insultos / acoso", "Spam / autopromocion", "Otro"];

const persistChatHistory = (auctionId, messages) => {
  if (typeof window === "undefined" || !auctionId) return;
  try {
    const serialized = messages
      .filter((m) => m && m.message)
      .slice(-80)
      .map((m) => ({
        id: m.id,
        author: m.author,
        userId: m.userId || null,
        message: m.message,
        timestamp: m.timestamp instanceof Date ? m.timestamp.toISOString() : m.timestamp,
      }));
    window.localStorage.setItem(`${CHAT_HISTORY_PREFIX}${auctionId}`, JSON.stringify(serialized));
  } catch {
    /* ignore */
  }
};

const loadChatHistory = (auctionId) => {
  if (typeof window === "undefined" || !auctionId) return null;
  try {
    const raw = window.localStorage.getItem(`${CHAT_HISTORY_PREFIX}${auctionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .map((m) => ({
        id: m.id || m.clientId || Date.now(),
        author: m.author || "Usuario",
        userId: m.userId || null,
        message: m.message || "",
        timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
      }))
      .filter((m) => m.message);
  } catch {
    return null;
  }
};

const readStreamState = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STREAM_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
    return null;
  } catch {
    return null;
  }
};

const normalizeDisplayName = (value) => {
  if (!value) return "Participante";
  const raw = String(value || "").trim();
  if (!raw) return "Participante";
  const at = raw.indexOf("@");
  if (at > 0) return raw.slice(0, at);
  return raw;
};

const resolveHostName = (auction, viewerId, viewerName) => {
  if (!auction) return "Subastador";
  const explicit = auction.host || auction.host_name || auction.hostName;
  if (explicit) return normalizeDisplayName(explicit);
  if (auction.hostId && viewerId && auction.hostId === viewerId && viewerName) {
    // Cuando el host es el usuario actual, usa su nombre legible.
    return normalizeDisplayName(viewerName);
  }
  return "Subastador";
};

const persistStreamState = (auctionId, mode) => {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      STREAM_STATE_KEY,
      JSON.stringify({ auctionId: auctionId || null, mode: mode || null, ts: Date.now() })
    );
  } catch {
    /* ignore */
  }
};

const clearStreamState = () => {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STREAM_STATE_KEY);
  } catch {
    /* ignore */
  }
};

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
  const latestAuctionRef = useRef(null);
  const latestIsHostRef = useRef(false);
  const reconnectTimerRef = useRef(null);
  const resumeAttemptedRef = useRef(false);

  const [setup, setSetup] = useState(defaultSetup);
  const [auction, setAuction] = useState(null);
  const [liveAuctions, setLiveAuctions] = useState([]);
  const [showSetup, setShowSetup] = useState(false);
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
  const chatIdsRef = useRef(new Set());

  const wsRef = useRef(null);
  const peersRef = useRef(new Map());

  const persistedStream = useMemo(() => readStreamState(), []);
  const shouldAutoResumeStream = useMemo(() => {
    if (!persistedStream?.auctionId || !auction?.id) return false;
    const sameAuction = String(persistedStream.auctionId) === String(auction.id);
    const recent = persistedStream.ts ? Date.now() - persistedStream.ts < 5 * 60 * 1000 : true;
    return sameAuction && recent;
  }, [auction?.id, persistedStream?.auctionId, persistedStream?.ts]);

  const viewerId = useMemo(() => (user?.id ? String(user.id) : null), [user?.id]);
  const viewerName = useMemo(
    () =>
      user?.nombre ||
      user?.username ||
      user?.email ||
      (user ? `Usuario-${String(user.id).slice(0, 6)}` : "Invitado"),
    [user?.nombre, user?.username, user?.email, user?.id]
  );
  const requireLogin = useMemo(() => !user || !token, [user, token]);
  const isHost = useMemo(() => !!auction && viewerId && auction.hostId === viewerId, [auction, viewerId]);
  const hostDisplayName = useMemo(
    () => resolveHostName(auction, viewerId, viewerName),
    [auction, viewerId, viewerName]
  );
  const isPro = (user?.premium_plan || user?.premiumPlan || "free") === "pro";
  const canHost = isPro && !requireLogin;
  const currentBidBase = useMemo(
    () => Math.max(Number(auction?.currentBid || auction?.startAmount || 0), 0),
    [auction?.currentBid, auction?.startAmount]
  );
  const modalBidBase = useMemo(() => Math.max(Number(confirmingBid || 0), 0), [confirmingBid]);

  const buildWsUrl = () => {
    let base = apiClient.defaults.baseURL || null;
    if (!base && typeof window !== "undefined") {
      const origin = window.location?.origin?.replace(/\/+$/, "") || "";
      base = `${origin}/api`;
    }
    if (!base) base = "http://localhost:3001/api";
    try {
      const url = new URL(base);
      url.pathname = "/ws";
      const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      url.protocol = url.protocol === "https:" && !isLocal ? "wss:" : "ws:";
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

  const loadAuctionDetails = async (auctionId) => {
    try {
      const full = await getAuctionApi(auctionId);
      const auctionData = full?.data?.auction || full?.data;
      const bids = full?.data?.bids || [];
      const parsed = adaptAuction({ ...auctionData, bids });
      setAuction(parsed);
    } catch {
      /* fallback handled by caller */
    }
  };

  // INICIO CAMBIO CHAT SUBASTA -> POLLING COMO CHAT DE Ã“RDENES
  const loadAuctionMessages = async () => {
    if (!auction?.id) return;
    try {
      const { data } = await listAuctionMessages(auction.id);
      const normalized = Array.isArray(data)
        ? data
            .map((m) => ({
              id: m.id || m.message_id || `${m.created_at || ""}-${m.sender_id || ""}`,
              author: normalizeDisplayName(m.sender_name || m.author || m.user),
              message: m.message || m.body || "",
              userId: m.sender_id || m.user_id || null,
              timestamp: m.created_at ? new Date(m.created_at) : new Date(),
            }))
            .filter((m) => m.message)
        : [];
      if (normalized.length) {
        chatIdsRef.current = new Set(normalized.map((m) => m.id));
        setChatMessages(normalized);
      } else {
        setChatMessages((prev) => (prev && prev.length ? prev : initialChat));
      }
    } catch (err) {
      const url = `${apiClient.defaults.baseURL || ""}/auctions/${auction.id}/messages`;
      const status = err?.response?.status;
      const body = err?.response?.data || err?.message;
      console.error("[auction-chat] fallo GET", url, status, body);
    }
  };
  // FIN CAMBIO CHAT SUBASTA -> POLLING COMO CHAT DE Ã“RDENES

  const sendChatMessage = async () => {
    const textValue = chatInput.trim();
    if (!textValue || !auction?.id) return;
    const msg = {
      id: crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}`,
      author: viewerName,
      message: textValue,
      userId: viewerId,
      timestamp: new Date(),
    };

    chatIdsRef.current.add(msg.id);
    setChatMessages((prev) => [...prev, msg]);
    setChatInput("");

    let sentViaWs = false;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        sendWs({
          type: "auction:chat",
          auctionId: auction.id,
          message: msg.message,
          author: msg.author,
          userId: msg.userId,
          id: msg.id,
          clientId: msg.id,
        });
        sentViaWs = true;
      } catch (err) {
        console.warn("[auction-chat] WS send fallo, se usa POST", err?.message || err);
      }
    }

    if (!sentViaWs) {
      try {
        const resp = await sendAuctionMessage(auction.id, { message: msg.message });
        if (resp?.data?.id) chatIdsRef.current.add(resp.data.id);
        console.info("[auction-chat] POST /auctions/:id/messages", resp?.status || resp?.statusText || "ok");
      } catch (err) {
        const status = err?.response?.status;
        const body = err?.response?.data || err?.message;
        console.error("[auction-chat] POST /auctions/:id/messages fallo", status, body);
        addToast?.("No pudimos enviar el mensaje. Reintenta.", "error");
      }
    }
  };

  const loadLiveAuction = async () => {
    setLoading(true);
    try {
      const { data } = await listAuctions();
      const normalized = Array.isArray(data) ? data.map(adaptAuction).filter(Boolean) : [];
      setLiveAuctions(normalized);
      const nextSelected = (() => {
        // Si el anfitriÃ³n tiene una subasta activa, reanudarla
        const mine = viewerId ? normalized.find((a) => a.hostId === viewerId) : null;
        if (mine) return mine.id;
        // Si hay stream pendiente guardado, intenta reanudarlo
        const persistedId = persistedStream?.auctionId;
        if (persistedId) {
          const found = normalized.find((a) => a.id === persistedId);
          if (found) return found.id;
        }
        // Si el usuario ya estaba viendo una subasta, mantenerla si sigue activa
        if (auction?.id) {
          const still = normalized.find((a) => a.id === auction.id);
          if (still) return still.id;
        }
        // Caso por defecto: no autoseleccionar, dejar en pagina de exploraciÃ³n
        return null;
      })();
      if (nextSelected) {
        await loadAuctionDetails(nextSelected);
      } else {
        setAuction(null);
      }
    } catch (err) {
      console.warn("No se pudieron cargar subastas activas", err?.message || err);
      setAuction((prev) => prev && prev.id ? prev : null);
      setLiveAuctions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLiveAuction();
  }, []);

  useEffect(() => {
    resumeAttemptedRef.current = false;
  }, [auction?.id]);

  useEffect(() => {
    latestAuctionRef.current = auction;
    latestIsHostRef.current = isHost;
    // refrescar set de IDs del chat cuando cambia la sala
    if (auction?.id) {
      chatIdsRef.current = new Set((chatMessages || []).map((m) => m.id));
    }
  }, [auction, isHost]);
  // CAMBIO CHAT SUBASTA -> POLLING COMO CHAT DE Ã“RDENES
  useEffect(() => {
    if (!auction?.id) return undefined;
    loadAuctionMessages();
    const intervalId = setInterval(() => {
      loadAuctionDetails(auction.id);
      loadAuctionMessages();
    }, 5000);
    return () => clearInterval(intervalId);
  }, [auction?.id]);
  useEffect(() => {
    if (!token) return;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      const url = buildWsUrl();
      if (!url) return;
      try {
        console.info("[auction-chat] conectando WS", url);
        const ws = new WebSocket(url);
        wsRef.current = ws;
        ws.onopen = () => {
          setWsReady(true);
          const current = latestAuctionRef.current;
          if (current?.id) {
            sendWs({ type: "auction:join", auctionId: current.id, role: latestIsHostRef.current ? "host" : "viewer" });
          }
        };
        ws.onerror = (ev) => {
          setWsReady(false);
          console.error("[auction-chat] WS error", ev?.message || ev?.type || ev);
        };
        ws.onclose = () => {
          setWsReady(false);
          if (stopped) return;
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(connect, 1000);
        };
        ws.onmessage = (event) => {
          let msg = null;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }
          const currentAuction = latestAuctionRef.current;
          const hostFlag = latestIsHostRef.current;
          const { type } = msg || {};
          if (!type) return;
          switch (type) {
            case "auction:viewer_joined":
              if (hostFlag && currentAuction?.id && msg.viewerId) {
                createPeerForViewer(msg.viewerId);
              }
              break;
            case "auction:chat": {
              if (msg.auctionId && currentAuction?.id && msg.auctionId !== currentAuction.id) break;
              const chatId = msg.id || msg.clientId || msg.message_id || Date.now();
              if (chatIdsRef.current.has(chatId)) break;
              chatIdsRef.current.add(chatId);
              setChatMessages((prev) => [
                ...prev,
                {
                  id: chatId,
                  author: normalizeDisplayName(msg.author || msg.user),
                  message: msg.message || msg.body || "",
                  userId: msg.userId || msg.senderId || null,
                  timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
                },
              ]);
              break;
            }
            case "auction:chat_history":
              if (Array.isArray(msg.messages)) {
                const history = msg.messages
                  .map((m) => ({
                    id: m.id || m.clientId || m.message_id || Date.now(),
                    author: normalizeDisplayName(m.author || m.user),
                    message: m.message || m.body || "",
                    userId: m.userId || m.senderId || null,
                    timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
                  }))
                  .filter((m) => m.message);
                if (history.length) {
                  const ids = new Set(history.map((m) => m.id));
                  chatIdsRef.current = ids;
                  setChatMessages(history);
                }
              }
              break;
            case "auction:bid": {
              if (msg.auctionId && currentAuction?.id && msg.auctionId !== currentAuction.id) break;
              const bidPayload = msg.bid || {};
              const rawName =
                bidPayload.bidder_masked ||
                msg.bidder_masked ||
                bidPayload.bidder ||
                bidPayload.bidder_name ||
                msg.bidder ||
                msg.bidder_name ||
                msg.user ||
                "Participante";
              const bidderMasked = bidPayload.bidder_masked || msg.bidder_masked || maskIdentity(rawName);
              const amount = Number(
                msg.current_bid ??
                  msg.amount ??
                  bidPayload.amount ??
                  currentAuction?.currentBid ??
                  0
              );
              setAuction((prev) =>
                prev
                  ? {
                      ...prev,
                      currentBid: amount,
                        bids: [
                          {
                            id: msg.id || msg.bid_id || bidPayload.id || Date.now(),
                            bidder: bidderMasked,
                            bidderMasked,
                            bidderId: bidPayload.bidder_id || msg.bidder_id || msg.userId || null,
                            amount,
                            timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
                          },
                          ...(prev.bids || []),
                      ].slice(0, 20),
                    }
                  : prev
              );
              break;
            }
            case "auction:offer":
              if (!hostFlag && msg.sdp) {
                handleOfferFromHost(msg);
              }
              break;
            case "auction:answer":
              if (hostFlag && msg.sdp && msg.from) {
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
      } catch {
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(connect, 1000);
      }
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
      }
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
    };
  }, [token]);

  useEffect(() => {
    if (!auction?.id) return;
    const storedPreview = getStoredPreview(auction.id);
    setPreviewImage(auction.previewImage || storedPreview || null);
    const localHistory = loadChatHistory(auction.id);
    if (localHistory && localHistory.length) {
      chatIdsRef.current = new Set(localHistory.map((m) => m.id));
      setChatMessages(localHistory);
    } else {
      chatIdsRef.current = new Set(initialChat.map((m) => m.id));
      setChatMessages(initialChat);
    }
  }, [auction?.id]);

  useEffect(() => {
    if (!auction?.id || !auction?.previewImage) return;
    setPreviewImage(auction.previewImage);
    storePreview(auction.id, auction.previewImage);
  }, [auction?.id, auction?.previewImage]);

  useEffect(() => {
    if (!auction?.id || !chatMessages?.length) return;
    persistChatHistory(auction.id, chatMessages);
  }, [auction?.id, chatMessages]);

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
    if (isHost && auction?.id && stream) {
      persistStreamState(auction.id, auction.streamMode);
    }
  }, [isHost, auction?.id, auction?.streamMode, stream]);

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
    clearStreamState();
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
          console.warn("No se pudo enviar la previsualizacion de la subasta", err?.message || err);
        }
      }
    }
    return dataUrl;
  };

  const startLocalStream = async (mode = setup.streamMode) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setStreamError("Tu navegador no soporta compartir pantalla o camara.");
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
      mediaStream.getTracks().forEach((track) => {
        track.onended = () => {
          setStream(null);
          setRemoteStream(null);
          setHasTriedStream(false);
          setIsStreamLoading(false);
          clearStreamState();
        };
      });
      setStream(mediaStream);
      setHasTriedStream(true);
      persistStreamState(auction?.id || "pending", mode);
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
      setStreamError(err?.message || "No pudimos iniciar la transmision.");
      throw err;
    } finally {
      setIsStreamLoading(false);
    }
  };

  useEffect(() => {
    if (!auction || !isHost) return;
    if (stream || isStreamLoading) return;
    const targetMode =
      (shouldAutoResumeStream && (persistedStream?.mode || auction.streamMode)) ||
      auction.streamMode ||
      setup.streamMode;
    if (shouldAutoResumeStream && !resumeAttemptedRef.current) {
      resumeAttemptedRef.current = true;
      startLocalStream(targetMode).catch(() => {});
      return;
    }
    if (!hasTriedStream && !resumeAttemptedRef.current) {
      resumeAttemptedRef.current = true;
      startLocalStream(targetMode).catch(() => {});
    }
  }, [
    auction,
    isHost,
    stream,
    isStreamLoading,
    shouldAutoResumeStream,
    hasTriedStream,
    setup.streamMode,
    persistedStream?.mode,
  ]);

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
    if (!canHost) {
      addToast("Necesitas Plan Pro para crear subastas", "warning");
      return;
    }
    if (auction && auction.hostId === viewerId) return;
    setIsStarting(true);
    try {
    const durationMinutes = Math.min(300, Math.max(5, Math.round(Number(setup.duration) || 0)));
    const safeTitle = (setup.title || "").trim();
    if (!stream) {
      await startLocalStream(setup.streamMode);
    }
    const snapshot = await capturePreview();
    const payload = {
      title: safeTitle || null,
      start_amount: Math.max(1000, Number(setup.startAmount) || 0),
      increment: Math.max(500, Number(setup.increment) || 0),
      duration_minutes: durationMinutes,
      stream_mode: setup.streamMode,
      preview_image: snapshot || null,
    };
    const { data } = await startAuctionApi(payload);
    const nextAuction = adaptAuction(data.auction || data);
    setAuction(nextAuction);
    setShowSetup(false);
      setHasTriedStream(false);
      setChatMessages([
        ...initialChat,
        {
          id: Date.now(),
          author: "Sistema",
          message: `${viewerName} inicia una subasta en vivo con inicio en ${currencyFormatter.format(payload.start_amount)}.`,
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
      addToast("La puja debe ser mayor o igual al mi­nimo permitido.", "warning");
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
                  // RESTAURAR ENMASCARAMIENTO USUARIO EN PUJAS
                  bidder: maskIdentity(viewerName),
                  bidderMasked: maskIdentity(viewerName),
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

  // CORRECCIÃ“N SINTAXIS BLOQUE SUBASTADOR
  const livePlaceholder =
    auction?.streamMode === "camera"
      ? `Subastador: ${hostDisplayName} esta usando su camara en directo.`
      : `Subastador: ${hostDisplayName} esta compartiendo su pantalla en directo.`;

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
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">Subasta en linea</p>
        <h1 className="text-3xl font-semibold text-slate-900">Transmite y recibe pujas en vivo</h1>
        <p className="text-sm text-slate-600">
          Organiza subastas en directo para tus i­tems o servicios gamer y permite que la comunidad participe con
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
                    {auction.title || "Subasta en vivo"}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {hostDisplayName} esta compartiendo {auction.streamMode === "screen" ? "pantalla" : "camara"} ·{" "}
                    <Countdown endsAt={auction.endsAt} />
                  </p>
                  {auction.hostId && (
                    <p className="text-sm font-semibold text-indigo-600">
                      {/* CAMBIO: LINK PERFIL SUBASTADOR */}
                      <Link to={`/perfil-publico/${auction.hostId}`}>Ver perfil del subastador</Link>
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">Puja actual</p>
                  <p className="text-3xl font-semibold text-slate-900">
                    {currencyFormatter.format(auction.currentBid)} CLP
                  </p>
                  <p className="text-xs text-slate-400">Incrementos de {currencyFormatter.format(auction.increment)}</p>
                  <div className="mt-2 w-64 ml-auto">
                    <PriceBreakdownPreview priceBase={currentBidBase} compact />
                  </div>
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
                    {auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando camara"}
                  </div>
                  <div className="absolute top-3 right-3">
                    <button
                      type="button"
                      onClick={() => setStreamReportOpen((p) => !p)}
                      className="rounded-full bg-black/60 text-white px-3 py-1 text-xs font-semibold hover:bg-black/80"
                    >
                      ‹¯ Reportar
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
                      Cambiar a camara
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
                  <p className="text-sm text-rose-500">Debes iniciar sesion para pujar.</p>
                ) : (
                  <p className="text-sm text-slate-500">Eres el subastador, solo los espectadores pueden pujar.</p>
                )}
              </div>

              <div className="mt-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold text-slate-700">Historial de pujas</p>
                  <p className="text-xs text-slate-400">Ultimas {auction.bids.length} pujas</p>
                </div>
                {auction.bids.length === 0 ? (
                  <p className="text-sm text-slate-500">Aun no hay pujas. Se el primero en participar.</p>
                ) : (
                  <ul className="space-y-2">
                    {auction.bids.map((bid, idx) => (
                        <li
                          key={`${bid.id || idx}`}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-2 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {bid.bidderMasked || bid.bidder || bid.bidder_name || "Participante"}
                            </p>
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
                    Configurar transmision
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
                          ¯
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
                  sendChatMessage();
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
          <div className="space-y-2">
            <p className="text-sm font-semibold text-indigo-500 uppercase tracking-wide">Explora subastas en vivo</p>
            <h2 className="text-2xl font-semibold text-slate-900">Busca tu mejor subasta</h2>
            <p className="text-sm text-slate-500">
              Todos pueden ver y pujar en las subastas activas. Si tienes Plan Premium podras crear tu propia sala.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={loadLiveAuction}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Actualizar subastas
            </button>
            <Link
              to="/catalogo"
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Ir al catalogo
            </Link>
            {canHost && (
              <button
                type="button"
                onClick={() => setShowSetup((v) => !v)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {showSetup ? "Ocultar configuracion" : "Crear subasta"}
              </button>
            )}
          </div>

          {liveAuctions.length === 0 ? (
            <p className="text-sm text-slate-500">Aun no hay subastas activas.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {liveAuctions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setShowSetup(false);
                    setAuction(a);
                    setChatMessages(initialChat);
                  }}
                  className="text-left rounded-2xl border border-slate-200 bg-slate-50 hover:bg-white hover:shadow-sm transition overflow-hidden"
                >
                  <div className="relative">
                    <img
                      src={a.previewImage || ""}
                      alt={a.title || resolveHostName(a, viewerId, viewerName) || "Subasta en vivo"}
                      className="h-32 w-full object-cover"
                    />
                    <span className="absolute top-2 left-2 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white shadow">
                      En vivo  {a.viewerCount || 0}
                    </span>
                  </div>
                  <div className="space-y-1 p-3">
                    <p className="text-[11px] uppercase font-semibold tracking-wide text-indigo-600">
                      {a.title || "Subasta en vivo"}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {resolveHostName(a, viewerId, viewerName)}  {currencyFormatter.format(a.currentBid || a.startAmount || 0)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Incremento mi­nimo: {currencyFormatter.format(a.increment || 0)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {canHost && showSetup && (
            <div className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-slate-50">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-700">Ti­tulo de la subasta</label>
                  <input
                    type="text"
                    value={setup.title}
                    maxLength={120}
                    onChange={(e) => setSetup((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Ej: Skin exclusiva, coaching, etc."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    autoComplete="off"
                  />
                </div>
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
                  <label className="block text-sm font-semibold text-slate-700">Incremento mi­nimo (CLP)</label>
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
                  <label className="block text-sm font-semibold text-slate-700">Duracion (minutos, entero)</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    step={1}
                    value={setup.duration}
                    onChange={(e) => setSetup((p) => ({ ...p, duration: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-700">Modo de transmision</label>
                  <select
                    value={setup.streamMode}
                    onChange={(e) => setSetup((p) => ({ ...p, streamMode: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="screen">Compartir pantalla</option>
                    <option value="camera">Mostrar camara</option>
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
                  Probar {setup.streamMode === "screen" ? "pantalla" : "camara"}
                </button>
                <Link to="/planes" className="text-sm font-semibold text-slate-600 hover:text-slate-800">
                  Conoce como mejorar tus subastas’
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
        </div>
      )}

      {confirmingBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Confirmar puja</h3>
            <p className="text-sm text-slate-600">
              Vas a ofertar {currencyFormatter.format(confirmingBid)}. ¿Deseas continuar?
            </p>
            <PriceBreakdownPreview priceBase={modalBidBase} compact className="mt-1" />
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
