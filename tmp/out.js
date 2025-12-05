import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  listAuctionMessages,
  sendAuctionMessage
} from "../services/api";
import apiClient from "../services/api";
const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0
});
const defaultSetup = {
  title: "",
  startAmount: 25e3,
  increment: 5e3,
  duration: 60,
  // minutos
  streamMode: "screen"
};
const CHAT_HISTORY_PREFIX = "auction-chat-history-";
const STREAM_STATE_KEY = "auction-stream-state";
const adaptAuction = (raw) => {
  if (!raw) return null;
  return {
    id: raw.id,
    // INICIO CAMBIO SUBASTADOR EN VEZ DE "ANFITRION"
    host: raw.host_name || raw.host || "Subastador",
    // FIN CAMBIO SUBASTADOR EN VEZ DE "ANFITRION"
    hostId: raw.host_id || raw.hostId,
    title: raw.title || raw.titulo || null,
    streamMode: raw.stream_mode || raw.streamMode || "screen",
    startAmount: Number(raw.start_amount ?? raw.startAmount ?? 0),
    increment: Number(raw.increment ?? 0),
    currentBid: Number(raw.current_bid ?? raw.currentBid ?? 0),
    status: raw.status || "LIVE",
    endsAt: raw.ends_at ? new Date(raw.ends_at) : raw.endsAt ? new Date(raw.endsAt) : null,
    startedAt: raw.started_at ? new Date(raw.started_at) : raw.startedAt ? new Date(raw.startedAt) : /* @__PURE__ */ new Date(),
    viewerCount: Number(raw.viewer_count ?? raw.viewers ?? 0),
    previewImage: raw.preview_image || raw.previewImage || null,
    bids: Array.isArray(raw.bids) ? raw.bids.map((b) => ({
      // INICIO CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)
      ...b,
      bidder_masked: b.bidder_masked || maskIdentity(b.bidder_name || b.bidder || b.user || ""),
      bidder: b.bidder_masked || maskIdentity(b.bidder_name || b.bidder || b.user || ""),
      bidder_name: b.bidder_name || b.bidder || b.user || void 0,
      // FIN CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)
      timestamp: b.timestamp ? new Date(b.timestamp) : /* @__PURE__ */ new Date(),
      amount: Number(b.amount ?? 0)
    })) : []
  };
};
const maskIdentity = (value = "") => {
  const raw = String(value || "").trim();
  if (!raw) return "##";
  const visible = raw.slice(0, 2);
  const masked = "#".repeat(Math.max(raw.length - 2, 2));
  return `${visible}${masked}`;
};
const initialChat = [
  { id: 1, author: "Sistema", message: "La sala de subastas est\xC3\xA1 lista para comenzar.", timestamp: /* @__PURE__ */ new Date() },
  {
    id: 2,
    author: "Moderador",
    message: "Recuerda respetar el incremento m\xC3\xADnimo y mantener el chat cordial.",
    timestamp: /* @__PURE__ */ new Date()
  }
];
const reportReasons = ["Contenido inapropiado", "Insultos / acoso", "Spam / autopromoci\xC3\xB3n", "Otro"];
const persistChatHistory = (auctionId, messages) => {
  if (typeof window === "undefined" || !auctionId) return;
  try {
    const serialized = messages.filter((m) => m && m.message).slice(-80).map((m) => ({
      id: m.id,
      author: m.author,
      userId: m.userId || null,
      message: m.message,
      timestamp: m.timestamp instanceof Date ? m.timestamp.toISOString() : m.timestamp
    }));
    window.localStorage.setItem(`${CHAT_HISTORY_PREFIX}${auctionId}`, JSON.stringify(serialized));
  } catch {
  }
};
const loadChatHistory = (auctionId) => {
  if (typeof window === "undefined" || !auctionId) return null;
  try {
    const raw = window.localStorage.getItem(`${CHAT_HISTORY_PREFIX}${auctionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((m) => ({
      id: m.id || m.clientId || Date.now(),
      author: m.author || "Usuario",
      userId: m.userId || null,
      message: m.message || "",
      timestamp: m.timestamp ? new Date(m.timestamp) : /* @__PURE__ */ new Date()
    })).filter((m) => m.message);
  } catch {
    return null;
  }
};
const normalizeAuctionMessage = (msg = {}) => {
  const rawTs = msg.timestamp || msg.created_at || msg.createdAt;
  const parsedTs = rawTs ? new Date(rawTs) : /* @__PURE__ */ new Date();
  return {
    id: msg.id || msg.message_id || msg.clientId || Date.now(),
    author: msg.sender_name || msg.author || msg.user || "Participante",
    userId: msg.sender_id || msg.userId || msg.user_id || null,
    message: msg.message || msg.body || "",
    timestamp: parsedTs instanceof Date && !Number.isNaN(parsedTs.getTime()) ? parsedTs : /* @__PURE__ */ new Date()
  };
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
const persistStreamState = (auctionId, mode) => {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      STREAM_STATE_KEY,
      JSON.stringify({ auctionId: auctionId || null, mode: mode || null, ts: Date.now() })
    );
  } catch {
  }
};
const clearStreamState = () => {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STREAM_STATE_KEY);
  } catch {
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
  }
};
function Countdown({ endsAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return /* @__PURE__ */ React.createElement("span", null, "En vivo");
  const diff = endsAt.getTime() - now;
  if (diff <= 0) return /* @__PURE__ */ React.createElement("span", null, "Cerrando...");
  const mins = Math.round(diff / 6e4);
  if (mins < 60) return /* @__PURE__ */ React.createElement("span", null, mins, " min restantes");
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return /* @__PURE__ */ React.createElement("span", null, hours, "h ", rem, "m restantes");
}
function Subasta() {
  const { user, token } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const latestAuctionRef = useRef(null);
  const latestIsHostRef = useRef(false);
  const reconnectTimerRef = useRef(null);
  const [setup, setSetup] = useState(defaultSetup);
  const [auction, setAuction] = useState(null);
  const [liveAuctions, setLiveAuctions] = useState([]);
  const [showSetup, setShowSetup] = useState(false);
  const [chatMessages, setChatMessages] = useState(initialChat);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatSending, setChatSending] = useState(false);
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
  const chatIdsRef = useRef(/* @__PURE__ */ new Set());
  const wsRef = useRef(null);
  const peersRef = useRef(/* @__PURE__ */ new Map());
  const persistedStream = useMemo(() => readStreamState(), []);
  const viewerId = useMemo(() => user?.id ? String(user.id) : null, [user?.id]);
  const viewerName = useMemo(
    () => user?.nombre || user?.username || user?.email || (user ? `Usuario-${String(user.id).slice(0, 6)}` : "Invitado"),
    [user?.nombre, user?.username, user?.email, user?.id]
  );
  const requireLogin = useMemo(() => !user || !token, [user, token]);
  const isHost = useMemo(() => !!auction && viewerId && auction.hostId === viewerId, [auction, viewerId]);
  const isPro = (user?.premium_plan || user?.premiumPlan || "free") === "pro";
  const canHost = isPro && !requireLogin;
  const buildWsUrl = () => {
    const base = apiClient.defaults.baseURL || "http://localhost:3001/api";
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
    } catch {
    }
  };
  const loadAuctionDetails = async (auctionId) => {
    try {
      const full = await getAuctionApi(auctionId);
      const auctionData = full?.data?.auction || full?.data;
      const bids = full?.data?.bids || [];
      const parsed = adaptAuction({ ...auctionData, bids });
      setAuction(parsed);
    } catch {
    }
  };
  const fetchAuctionChat = useCallback(
    async (auctionId) => {
      if (!auctionId || !token) return;
      setChatLoading(true);
      setChatError("");
      try {
        const { data } = await listAuctionMessages(auctionId);
        const parsed = Array.isArray(data) ? data.map((msg) => normalizeAuctionMessage({ ...msg, auctionId })).filter((msg) => msg.message) : [];
        chatIdsRef.current = new Set(parsed.map((m) => m.id));
        setChatMessages(parsed);
      } catch (err) {
        setChatError(
          err?.response?.data?.message || "No se pudieron cargar los mensajes de la subasta."
        );
        chatIdsRef.current = new Set(initialChat.map((m) => m.id));
        setChatMessages(initialChat);
      } finally {
        setChatLoading(false);
      }
    },
    [token]
  );
  const loadLiveAuction = async () => {
    setLoading(true);
    try {
      const { data } = await listAuctions();
      const normalized = Array.isArray(data) ? data.map(adaptAuction).filter(Boolean) : [];
      setLiveAuctions(normalized);
      const nextSelected = (() => {
        const mine = viewerId ? normalized.find((a) => a.hostId === viewerId) : null;
        if (mine) return mine.id;
        const persistedId = persistedStream?.auctionId;
        if (persistedId) {
          const found = normalized.find((a) => a.id === persistedId);
          if (found) return found.id;
        }
        if (auction?.id) {
          const still = normalized.find((a) => a.id === auction.id);
          if (still) return still.id;
        }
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
    latestAuctionRef.current = auction;
    latestIsHostRef.current = isHost;
    if (auction?.id) {
      chatIdsRef.current = new Set((chatMessages || []).map((m) => m.id));
    }
  }, [auction, isHost]);
  useEffect(() => {
    if (!token) return;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      const url = buildWsUrl();
      if (!url) return;
      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;
        ws.onopen = () => {
          setWsReady(true);
          const current = latestAuctionRef.current;
          if (current?.id) {
            sendWs({ type: "auction:join", auctionId: current.id, role: latestIsHostRef.current ? "host" : "viewer" });
          }
        };
        ws.onerror = () => {
          setWsReady(false);
        };
        ws.onclose = () => {
          setWsReady(false);
          if (stopped) return;
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(connect, 1e3);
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
              const incoming = normalizeAuctionMessage(msg);
              if (!incoming.message) break;
              if (chatIdsRef.current.has(incoming.id)) break;
              chatIdsRef.current.add(incoming.id);
              setChatMessages((prev) => [...prev, incoming]);
              break;
            }
            case "auction:chat_history":
              if (Array.isArray(msg.messages)) {
                const history = msg.messages.map(
                  (m) => normalizeAuctionMessage({
                    ...m,
                    auctionId: msg.auctionId || currentAuction?.id || null
                  })
                ).filter((m) => m.message);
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
              const amount = Number(
                msg.current_bid ?? msg.amount ?? bidPayload.amount ?? currentAuction?.currentBid ?? 0
              );
              const maskedBidder = bidPayload.bidder_masked || msg.bidder_masked || (bidPayload.bidder_name ? maskIdentity(bidPayload.bidder_name) : null) || (msg.bidder_name ? maskIdentity(msg.bidder_name) : null) || (bidPayload.user ? maskIdentity(bidPayload.user) : null) || (msg.user ? maskIdentity(msg.user) : null) || "Participante";
              setAuction(
                (prev) => prev ? {
                  ...prev,
                  currentBid: amount,
                  bids: [
                    {
                      id: msg.id || msg.bid_id || bidPayload.id || Date.now(),
                      // INICIO CAMBIO PUJAS ANÃ“NIMAS (ENMASCARAR USUARIO)
                      bidder: maskedBidder,
                      bidder_masked: maskedBidder,
                      bidder_name: bidPayload.bidder_name || msg.bidder_name || maskedBidder,
                      // FIN CAMBIO PUJAS ANÃ“NIMAS (ENMASCARAR USUARIO)
                      bidderId: bidPayload.bidder_id || msg.bidder_id || msg.userId || null,
                      amount,
                      timestamp: msg.timestamp ? new Date(msg.timestamp) : /* @__PURE__ */ new Date()
                    },
                    ...prev.bids || []
                  ].slice(0, 20)
                } : prev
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
                if (pcAns) pcAns.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {
                });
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
        reconnectTimerRef.current = setTimeout(connect, 1e3);
      }
    };
    connect();
    return () => {
      stopped = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
        }
      }
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
    };
  }, [token]);
  useEffect(() => {
    if (!auction?.id) return;
    const storedPreview = getStoredPreview(auction.id);
    setPreviewImage(auction.previewImage || storedPreview || null);
    chatIdsRef.current = new Set(initialChat.map((m) => m.id));
    setChatMessages(initialChat);
    setChatError(requireLogin ? "Inicia sesion para participar en el chat." : "");
    if (!requireLogin) {
      fetchAuctionChat(auction.id);
    }
  }, [auction?.id, auction?.previewImage, fetchAuctionChat, requireLogin]);
  const displayStream = isHost ? stream : remoteStream;
  useEffect(() => {
    if (!videoRef.current) return;
    if (videoRef.current.srcObject !== displayStream) {
      videoRef.current.srcObject = displayStream || null;
    }
    const shouldMute = isHost ? isStreamMuted : false;
    const targetVolume = isHost ? isStreamMuted ? 0 : volume : volume;
    videoRef.current.muted = shouldMute;
    videoRef.current.volume = targetVolume;
    if (displayStream) {
      videoRef.current.play().catch(() => {
      });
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
  const createPeerForViewer = async (viewerId2) => {
    if (!auction?.id || !stream) return null;
    const id = String(viewerId2);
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
      setAuction((prev) => prev ? { ...prev, previewImage: dataUrl } : prev);
      storePreview(auction.id, dataUrl);
      if (sendToApi) {
        try {
          await setAuctionPreviewApi(auction.id, dataUrl);
        } catch (err) {
          console.warn("No se pudo enviar la previsualizaci\xC3\xB3n de la subasta", err?.message || err);
        }
      }
    }
    return dataUrl;
  };
  const startLocalStream = async (mode = setup.streamMode) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setStreamError("Tu navegador no soporta compartir pantalla o c\xC3\xA1mara.");
      throw new Error("No hay soporte de captura multimedia.");
    }
    setIsStreamLoading(true);
    setStreamError("");
    try {
      const constraints = { video: true, audio: true };
      const mediaStream = mode === "camera" ? await navigator.mediaDevices.getUserMedia(constraints) : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stopStream();
      setStream(mediaStream);
      setHasTriedStream(true);
      persistStreamState(auction?.id || "pending", mode);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.muted = true;
        videoRef.current.volume = 0;
        videoRef.current.play().catch(() => {
        });
      }
      setSetup((prev) => ({ ...prev, streamMode: mode }));
      setAuction((prev) => prev ? { ...prev, streamMode: mode } : prev);
      setTimeout(() => capturePreview(true), 200);
    } catch (err) {
      setStreamError(err?.message || "No pudimos iniciar la transmisi\xC3\xB3n.");
      throw err;
    } finally {
      setIsStreamLoading(false);
    }
  };
  useEffect(() => {
    if (!auction || !isHost) return;
    if (stream || isStreamLoading) return;
    if (!hasTriedStream) {
      startLocalStream(auction.streamMode || setup.streamMode).catch(() => {
      });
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
        start_amount: Math.max(1e3, Number(setup.startAmount) || 0),
        increment: Math.max(500, Number(setup.increment) || 0),
        duration_minutes: durationMinutes,
        stream_mode: setup.streamMode,
        preview_image: snapshot || null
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
          message: `${viewerName} inici\xC3\xB3 una subasta en vivo con inicio en ${currencyFormatter.format(payload.start_amount)}.`,
          timestamp: /* @__PURE__ */ new Date()
        }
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
        { id: Date.now(), author: "Sistema", message: "Subasta cerrada.", timestamp: /* @__PURE__ */ new Date() }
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
      addToast("La puja debe ser mayor o igual al m\xC3\xADnimo permitido.", "warning");
      return;
    }
    setConfirmingBid(parsed);
  };
  const submitBid = async (parsed) => {
    try {
      await placeBidApi(auction.id, parsed);
      setAuction(
        (prev) => prev ? {
          ...prev,
          currentBid: parsed,
          bids: [
            {
              id: Date.now(),
              bidder: viewerName,
              bidderId: viewerId,
              amount: parsed,
              timestamp: /* @__PURE__ */ new Date()
            },
            ...prev.bids || []
          ].slice(0, 20)
        } : prev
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
    return Array.from(
      { length: 4 },
      (_, idx) => Math.round((auction.currentBid || 0) + (auction.increment || 0) * (idx + 1))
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
  const hostLabel = auction?.host || "Subastador";
  const livePlaceholder = auction?.streamMode === "camera" ? `Subastador: ${hostLabel} esta usando su camara en directo.` : `Subastador: ${hostLabel} esta compartiendo su pantalla en directo.`;
  useEffect(() => {
    if (!auction?.id) return;
    if (isHost) return;
    let active = true;
    enterAuctionView(auction.id).then((res) => {
      const count = res?.data?.viewer_count;
      if (Number.isFinite(count)) {
        setAuction((prev) => prev ? { ...prev, viewerCount: count } : prev);
      }
    }).catch(() => {
    });
    return () => {
      if (active)
        leaveAuctionView(auction.id).then((res) => {
          const count = res?.data?.viewer_count;
          if (Number.isFinite(count)) {
            setAuction((prev) => prev ? { ...prev, viewerCount: count } : prev);
          }
        }).catch(() => {
        });
      active = false;
    };
  }, [auction?.id, isHost]);
  useEffect(() => {
    if (!isHost || !stream || !auction?.id) return;
    const id = setInterval(() => {
      capturePreview(true);
    }, 4e3);
    return () => clearInterval(id);
  }, [isHost, stream, auction?.id]);
  return /* @__PURE__ */ React.createElement("div", { className: "max-w-6xl mx-auto px-4 py-8 space-y-6" }, /* @__PURE__ */ React.createElement("header", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("p", { className: "text-sm font-semibold text-indigo-500 uppercase tracking-wide" }, "Subasta en l\xC3\xADnea"), /* @__PURE__ */ React.createElement("h1", { className: "text-3xl font-semibold text-slate-900" }, "Transmite y recibe pujas en vivo"), /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-600" }, "Organiza subastas en directo para tus \xC3\xADtems o servicios gamer y permite que la comunidad participe con incrementos guiados.")), loading ? /* @__PURE__ */ React.createElement("div", { className: "flex justify-center py-16" }, /* @__PURE__ */ React.createElement("div", { className: "h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" })) : auction ? /* @__PURE__ */ React.createElement("div", { className: "grid gap-6 lg:grid-cols-3" }, /* @__PURE__ */ React.createElement("div", { className: "lg:col-span-2 space-y-4" }, /* @__PURE__ */ React.createElement("div", { className: "bg-white border border-slate-200 rounded-3xl shadow-sm p-6" }, /* @__PURE__ */ React.createElement("div", { className: "flex flex-col gap-2 md:flex-row md:items-center md:justify-between" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("p", { className: "text-xs uppercase font-semibold tracking-wider text-emerald-500" }, "Subasta en progreso"), /* @__PURE__ */ React.createElement("h2", { className: "text-2xl font-semibold text-slate-900" }, auction.title || "Subasta en vivo"), /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, /* @__PURE__ */ React.createElement(Link, { to: `/perfil-publico/${auction.hostId}`, className: "font-semibold text-indigo-600 hover:underline" }, auction.host), " ", "esta compartiendo ", auction.streamMode === "screen" ? "pantalla" : "camara", " - ", /* @__PURE__ */ React.createElement(Countdown, { endsAt: auction.endsAt }))), /* @__PURE__ */ React.createElement("div", { className: "text-right" }, /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "Puja actual"), /* @__PURE__ */ React.createElement("p", { className: "text-3xl font-semibold text-slate-900" }, currencyFormatter.format(auction.currentBid), " CLP"), /* @__PURE__ */ React.createElement("p", { className: "text-xs text-slate-400" }, "Incrementos de ", currencyFormatter.format(auction.increment)))), /* @__PURE__ */ React.createElement("div", { className: "mt-6 relative" }, /* @__PURE__ */ React.createElement("div", { className: "relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center" }, displayStream ? /* @__PURE__ */ React.createElement("video", { ref: videoRef, autoPlay: true, playsInline: true, className: "h-full w-full object-cover" }) : previewImage ? /* @__PURE__ */ React.createElement("img", { src: previewImage, alt: "Vista previa de la subasta", className: "h-full w-full object-cover" }) : /* @__PURE__ */ React.createElement("div", { className: "text-sm text-center px-6" }, livePlaceholder), /* @__PURE__ */ React.createElement("div", { className: "absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white" }, "En vivo \xC2\xB7 ", auction.viewerCount || 0, " viendo"), /* @__PURE__ */ React.createElement("div", { className: "absolute bottom-3 left-3 text-xs text-white/80 bg-black/40 rounded-full px-3 py-1" }, auction.streamMode === "screen" ? "Compartiendo pantalla" : "Mostrando c\xC3\xA1mara"), /* @__PURE__ */ React.createElement("div", { className: "absolute top-3 right-3" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => setStreamReportOpen((p) => !p),
      className: "rounded-full bg-black/60 text-white px-3 py-1 text-xs font-semibold hover:bg-black/80"
    },
    "\xE2\u2039\xAF Reportar"
  ), streamReportOpen && /* @__PURE__ */ React.createElement("div", { className: "absolute right-0 mt-2 w-48 rounded-lg bg-white border shadow-lg z-20" }, reportReasons.map((reason) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: reason,
      type: "button",
      onClick: () => handleReport(`Stream: ${reason}`),
      className: "w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
    },
    reason
  ))))), streamError && /* @__PURE__ */ React.createElement("p", { className: "text-sm text-rose-600 mt-2" }, streamError)), /* @__PURE__ */ React.createElement("div", { className: "mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500" }, /* @__PURE__ */ React.createElement("span", { className: "font-semibold" }, "Volumen"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "range",
      min: "0",
      max: "1",
      step: "0.05",
      value: isStreamMuted ? 0 : volume,
      onChange: (e) => {
        setIsStreamMuted(false);
        setVolume(Number(e.target.value));
      },
      className: "flex-1 h-1 rounded-full accent-indigo-600"
    }
  ), /* @__PURE__ */ React.createElement("span", { className: "w-12 text-right text-slate-600" }, Math.round((isStreamMuted ? 0 : volume) * 100), "%"), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: handleVolumeDown,
      className: "rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
    },
    "Bajar volumen"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => setIsStreamMuted((prev) => !prev),
      className: "rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
    },
    isStreamMuted ? "Reactivar audio" : "Silenciar"
  ), isHost && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => startLocalStream("screen"),
      disabled: isStreamLoading,
      className: "rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
    },
    "Cambiar a pantalla"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => startLocalStream("camera"),
      disabled: isStreamLoading,
      className: "rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
    },
    "Cambiar a c\xC3\xA1mara"
  ))), /* @__PURE__ */ React.createElement("div", { className: "mt-4 flex flex-col gap-3" }, user && !isHost ? /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("p", { className: "text-sm font-semibold text-slate-700" }, "Pujar al instante"), /* @__PURE__ */ React.createElement("div", { className: "flex flex-wrap gap-2" }, quickBids.map((v, idx) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: `quick-bid-${v}-${idx}`,
      type: "button",
      onClick: () => placeBid(v),
      className: "rounded-xl border px-3 py-2 text-sm font-semibold border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
    },
    currencyFormatter.format(v)
  ))), /* @__PURE__ */ React.createElement("div", { className: "flex flex-col gap-2 sm:flex-row sm:items-center" }, /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "number",
      value: customBid,
      onChange: (e) => setCustomBid(e.target.value),
      placeholder: "Ingresa tu oferta",
      className: "flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
      autoComplete: "off"
    }
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => customBid && placeBid(customBid),
      className: "rounded-xl px-5 py-2 text-white font-semibold bg-emerald-500 hover:bg-emerald-400"
    },
    "Enviar puja"
  ))) : !user ? /* @__PURE__ */ React.createElement("p", { className: "text-sm text-rose-500" }, "Debes iniciar sesion para pujar.") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "Eres el subastador, solo los espectadores pueden pujar."))), /* @__PURE__ */ React.createElement("div", { className: "mt-6" }, /* @__PURE__ */ React.createElement("div", { className: "flex items-center justify-between mb-3" }, /* @__PURE__ */ React.createElement("p", { className: "text-sm font-semibold text-slate-700" }, "Historial de pujas"), /* @__PURE__ */ React.createElement("p", { className: "text-xs text-slate-400" }, "\xC3\u0161ltimas ", auction.bids.length, " pujas")), auction.bids.length === 0 ? /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "A\xC3\xBAn no hay pujas. S\xC3\xA9 el primero en participar.") : /* @__PURE__ */ React.createElement("ul", { className: "space-y-2" }, auction.bids.map((bid, idx) => /* @__PURE__ */ React.createElement(
    "li",
    {
      key: `${bid.id || idx}`,
      className: "flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-2 text-sm"
    },
    /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("p", { className: "font-semibold text-slate-900" }, bid.bidder_masked || bid.bidder || bid.bidder_name), /* @__PURE__ */ React.createElement("p", { className: "text-xs text-slate-400" }, bid.timestamp instanceof Date ? bid.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) : "")),
    /* @__PURE__ */ React.createElement("p", { className: "text-base font-semibold text-slate-900" }, currencyFormatter.format(bid.amount))
  )))), auction.hostId === viewerId && /* @__PURE__ */ React.createElement("div", { className: "mt-6 flex flex-wrap gap-2" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: finishAuction,
      disabled: isFinishing,
      className: "rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
    },
    isFinishing ? "Cerrando..." : "Finalizar subasta"
  ), /* @__PURE__ */ React.createElement(
    Link,
    {
      to: "/subasta",
      className: "rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
    },
    "Configurar transmisi\xC3\xB3n"
  )))), /* @__PURE__ */ React.createElement("div", { className: "space-y-4" }, /* @__PURE__ */ React.createElement("div", { className: "bg-white border border-slate-200 rounded-3xl shadow-sm p-6 flex flex-col h-full" }, /* @__PURE__ */ React.createElement("div", { className: "flex items-center justify-between mb-4" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("p", { className: "text-xs font-semibold text-indigo-500 uppercase tracking-wide" }, "Chat interactivo"), /* @__PURE__ */ React.createElement("h3", { className: "text-xl font-semibold text-slate-900" }, "Participa en vivo")), /* @__PURE__ */ React.createElement("span", { className: "text-xs text-slate-400" }, chatMessages.length, " mensajes")), /* @__PURE__ */ React.createElement("div", { className: "flex-1 overflow-y-auto space-y-3 pr-2" }, chatError && /* @__PURE__ */ React.createElement("p", { className: "text-sm text-rose-600" }, chatError), chatLoading && /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-400" }, "Cargando chat..."), !chatLoading && chatMessages.length === 0 && !chatError && /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "Aun no hay mensajes en esta subasta."), chatMessages.map((msg) => /* @__PURE__ */ React.createElement("div", { key: msg.id, className: "rounded-2xl bg-slate-50 px-3 py-2" }, /* @__PURE__ */ React.createElement("div", { className: "flex items-center justify-between text-xs text-slate-400" }, /* @__PURE__ */ React.createElement("div", { className: "flex items-center gap-2" }, /* @__PURE__ */ React.createElement("span", { className: "font-semibold text-slate-600" }, msg.author), /* @__PURE__ */ React.createElement("span", null, msg.timestamp instanceof Date ? msg.timestamp.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) : "")), /* @__PURE__ */ React.createElement("div", { className: "relative" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => setChatReportOpenId((prev) => prev === msg.id ? null : msg.id),
      className: "rounded-full px-2 py-1 hover:text-rose-500",
      "aria-label": `Reportar a ${msg.author}`
    },
    "..."
  ), chatReportOpenId === msg.id && /* @__PURE__ */ React.createElement("div", { className: "absolute right-0 mt-1 w-44 rounded-lg border border-rose-100 bg-white shadow-lg z-10" }, reportReasons.map((reason) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: reason,
      type: "button",
      onClick: () => handleReport(`Chat (${msg.author}): ${reason}`),
      className: "w-full text-left px-3 py-2 text-xs text-slate-600 hover:bg-rose-50"
    },
    reason
  ))))), /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-700" }, msg.message)))), /* @__PURE__ */ React.createElement(
    "form",
    {
      className: "mt-4 flex gap-2",
      onSubmit: async (e) => {
        e.preventDefault();
        if (!chatInput.trim()) return;
        if (!auction?.id) return;
        if (requireLogin) {
          addToast("Inicia sesion para enviar mensajes en la subasta.", "warning");
          return;
        }
        setChatSending(true);
        try {
          const { data } = await sendAuctionMessage(auction.id, { message: chatInput.trim() });
          const persisted = normalizeAuctionMessage({ ...data, auctionId: auction.id });
          if (persisted.message && !chatIdsRef.current.has(persisted.id)) {
            chatIdsRef.current.add(persisted.id);
            setChatMessages((prev) => [...prev, persisted]);
          }
          setChatInput("");
        } catch (err) {
          addToast(err?.response?.data?.message || "No se pudo enviar el mensaje", "error");
        } finally {
          setChatSending(false);
        }
      }
    },
    /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "text",
        placeholder: "Escribe en el chat",
        value: chatInput,
        onChange: (e) => setChatInput(e.target.value),
        className: "flex-1 rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
        autoComplete: "off",
        disabled: requireLogin || chatSending || !auction
      }
    ),
    /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "submit",
        disabled: requireLogin || chatSending || !auction,
        className: "rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
      },
      chatSending ? "Enviando..." : "Enviar"
    )
  )))) : /* @__PURE__ */ React.createElement("div", { className: "bg-white border border-slate-200 rounded-3xl shadow-sm p-6 space-y-4" }, /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("p", { className: "text-sm font-semibold text-indigo-500 uppercase tracking-wide" }, "Explora subastas en vivo"), /* @__PURE__ */ React.createElement("h2", { className: "text-2xl font-semibold text-slate-900" }, "Busca tu mejor subasta"), /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "Todos pueden ver y pujar en las subastas activas. Si tienes Plan Pro podr\xC3\xA1s crear tu propia sala.")), /* @__PURE__ */ React.createElement("div", { className: "flex flex-wrap gap-3" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: loadLiveAuction,
      className: "rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
    },
    "Actualizar subastas"
  ), /* @__PURE__ */ React.createElement(
    Link,
    {
      to: "/catalogo",
      className: "rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
    },
    "Ir al cat\xC3\xA1logo"
  ), canHost && /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => setShowSetup((v) => !v),
      className: "rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
    },
    showSetup ? "Ocultar configuraci\xC3\xB3n" : "Crear subasta"
  )), liveAuctions.length === 0 ? /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-500" }, "A\xC3\xBAn no hay subastas activas.") : /* @__PURE__ */ React.createElement("div", { className: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" }, liveAuctions.map((a) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: a.id,
      type: "button",
      onClick: () => {
        setShowSetup(false);
        setAuction(a);
        setChatMessages(initialChat);
      },
      className: "text-left rounded-2xl border border-slate-200 bg-slate-50 hover:bg-white hover:shadow-sm transition overflow-hidden"
    },
    /* @__PURE__ */ React.createElement("div", { className: "relative" }, /* @__PURE__ */ React.createElement(
      "img",
      {
        src: a.previewImage || "",
        alt: a.title || a.host || "Subasta en vivo",
        className: "h-32 w-full object-cover"
      }
    ), /* @__PURE__ */ React.createElement("span", { className: "absolute top-2 left-2 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white shadow" }, "En vivo \xC2\xB7 ", a.viewerCount || 0)),
    /* @__PURE__ */ React.createElement("div", { className: "space-y-1 p-3" }, /* @__PURE__ */ React.createElement("p", { className: "text-[11px] uppercase font-semibold tracking-wide text-indigo-600" }, a.title || "Subasta en vivo"), /* @__PURE__ */ React.createElement("p", { className: "text-sm font-semibold text-slate-900" }, "Subastador: ", a.host || "Subastador", " - ", currencyFormatter.format(a.currentBid || a.startAmount || 0)), /* @__PURE__ */ React.createElement("p", { className: "text-xs text-slate-500" }, "Incremento m\xC3\xADnimo: ", currencyFormatter.format(a.increment || 0)))
  ))), canHost && showSetup && /* @__PURE__ */ React.createElement("div", { className: "border border-slate-200 rounded-2xl p-4 space-y-3 bg-slate-50" }, /* @__PURE__ */ React.createElement("div", { className: "grid gap-3 sm:grid-cols-2" }, /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("label", { className: "block text-sm font-semibold text-slate-700" }, "T\xC3\xADtulo de la subasta"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "text",
      value: setup.title,
      maxLength: 120,
      onChange: (e) => setSetup((p) => ({ ...p, title: e.target.value })),
      placeholder: "Ej: Skin exclusiva, coaching, etc.",
      className: "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
      autoComplete: "off"
    }
  )), /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("label", { className: "block text-sm font-semibold text-slate-700" }, "Monto inicial (CLP)"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "number",
      min: 1e3,
      value: setup.startAmount,
      onChange: (e) => setSetup((p) => ({ ...p, startAmount: e.target.value })),
      className: "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
      autoComplete: "off"
    }
  )), /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("label", { className: "block text-sm font-semibold text-slate-700" }, "Incremento m\xC3\xADnimo (CLP)"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "number",
      min: 500,
      value: setup.increment,
      onChange: (e) => setSetup((p) => ({ ...p, increment: e.target.value })),
      className: "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
      autoComplete: "off"
    }
  )), /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("label", { className: "block text-sm font-semibold text-slate-700" }, "Duraci\xC3\xB3n (minutos, entero)"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "number",
      min: 5,
      max: 300,
      step: 1,
      value: setup.duration,
      onChange: (e) => setSetup((p) => ({ ...p, duration: e.target.value })),
      className: "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500",
      autoComplete: "off"
    }
  )), /* @__PURE__ */ React.createElement("div", { className: "space-y-2" }, /* @__PURE__ */ React.createElement("label", { className: "block text-sm font-semibold text-slate-700" }, "Modo de transmisi\xC3\xB3n"), /* @__PURE__ */ React.createElement(
    "select",
    {
      value: setup.streamMode,
      onChange: (e) => setSetup((p) => ({ ...p, streamMode: e.target.value })),
      className: "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
    },
    /* @__PURE__ */ React.createElement("option", { value: "screen" }, "Compartir pantalla"),
    /* @__PURE__ */ React.createElement("option", { value: "camera" }, "Mostrar c\xC3\xA1mara")
  ))), /* @__PURE__ */ React.createElement("div", { className: "flex flex-wrap gap-3" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: startAuction,
      disabled: isStarting,
      className: "rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
    },
    isStarting ? "Iniciando..." : "Iniciar subasta"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      onClick: () => startLocalStream(setup.streamMode),
      disabled: isStreamLoading,
      className: "rounded-xl bg-slate-100 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
    },
    "Probar ",
    setup.streamMode === "screen" ? "pantalla" : "c\xC3\xA1mara"
  ), /* @__PURE__ */ React.createElement(Link, { to: "/planes", className: "text-sm font-semibold text-slate-600 hover:text-slate-800" }, "Conoce c\xC3\xB3mo mejorar tus subastas \xE2\u2020\u2019")), streamError && /* @__PURE__ */ React.createElement("p", { className: "text-sm text-rose-600" }, streamError), stream && /* @__PURE__ */ React.createElement("div", { className: "mt-4 relative aspect-video rounded-2xl bg-slate-900/90 text-slate-200 overflow-hidden flex items-center justify-center" }, /* @__PURE__ */ React.createElement("video", { ref: videoRef, autoPlay: true, playsInline: true, muted: true, className: "h-full w-full object-cover" }), /* @__PURE__ */ React.createElement("div", { className: "absolute top-3 left-3 inline-flex items-center rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white" }, "Vista previa")))), confirmingBid && /* @__PURE__ */ React.createElement("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" }, /* @__PURE__ */ React.createElement("div", { className: "bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm space-y-4" }, /* @__PURE__ */ React.createElement("h3", { className: "text-lg font-semibold text-slate-900" }, "Confirmar puja"), /* @__PURE__ */ React.createElement("p", { className: "text-sm text-slate-600" }, "Vas a ofertar ", currencyFormatter.format(confirmingBid), ". \xC2\xBFDeseas continuar?"), /* @__PURE__ */ React.createElement("div", { className: "flex justify-end gap-2" }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: "px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50",
      onClick: () => setConfirmingBid(null)
    },
    "Cancelar"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: "px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500",
      onClick: () => submitBid(confirmingBid)
    },
    "Confirmar"
  )))));
}
export {
  Subasta as default
};
