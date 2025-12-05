import { WebSocketServer } from "ws";
import { randomUUID } from "crypto";
import { pool } from "../config/db.js";
import jwt from "../utils/jwt.js";

const clients = new Map(); // userId => Set<ws>
const auctions = new Map(); // auctionId => { host: ws|null, viewers: Map<userId, ws> }
const chatHistory = new Map(); // auctionId => Array<messages> (cache)
let wss = null;

function cleanupSocket(ws) {
  try {
    if (ws.userId && clients.has(ws.userId)) {
      const set = clients.get(ws.userId);
      set.delete(ws);
      if (set.size === 0) clients.delete(ws.userId);
    }
    if (ws.auctionId) {
      const room = auctions.get(ws.auctionId);
      if (room) {
        if (room.host === ws) room.host = null;
        room.viewers?.forEach((viewerWs, vid) => {
          if (viewerWs === ws) room.viewers.delete(vid);
        });
        if (!room.host && room.viewers.size === 0) {
          auctions.delete(ws.auctionId);
        }
      }
    }
  } catch {}
}

function send(ws, payload) {
  try {
    ws.send(JSON.stringify(payload));
  } catch {}
}

function broadcastToUsers(userIds, event) {
  for (const uid of userIds) {
    const set = clients.get(String(uid));
    if (!set) continue;
    for (const ws of set) {
      send(ws, event);
    }
  }
}

function forwardOffer({ auctionId, targetId, from, sdp }) {
  const room = auctions.get(auctionId);
  if (!room) return;
  if (targetId === "host") {
    if (room.host) send(room.host, { type: "auction:offer", auctionId, from, sdp });
    return;
  }
  const viewer = room.viewers.get(String(targetId));
  if (viewer) send(viewer, { type: "auction:offer", auctionId, from, sdp });
}

function forwardAnswer({ auctionId, targetId, from, sdp }) {
  const room = auctions.get(auctionId);
  if (!room) return;
  if (targetId === "host" && room.host) {
    send(room.host, { type: "auction:answer", auctionId, from, sdp });
  }
}

function forwardIce({ auctionId, targetId, from, candidate }) {
  const room = auctions.get(auctionId);
  if (!room) return;
  if (targetId === "host" && room.host) {
    send(room.host, { type: "auction:ice", auctionId, from, candidate });
    return;
  }
  const viewer = room.viewers.get(String(targetId));
  if (viewer) send(viewer, { type: "auction:ice", auctionId, from, candidate });
}

async function joinAuction(ws, { auctionId, role }) {
  if (!auctionId) return;
  if (!auctions.has(auctionId)) {
    auctions.set(auctionId, { host: null, viewers: new Map() });
  }
  const room = auctions.get(auctionId);
  ws.auctionId = auctionId;
  if (role === "host") {
    room.host = ws;
    // Notificar a espectadores que llegÃ³ host
    room.viewers.forEach((viewerWs) => send(viewerWs, { type: "auction:host_ready", auctionId }));
  } else {
    room.viewers.set(String(ws.userId), ws);
    // Notificar al host que llegÃ³ un viewer
    if (room.host) {
      send(room.host, { type: "auction:viewer_joined", auctionId, viewerId: ws.userId });
    }
  }
  const history = chatHistory.get(auctionId);
  if (history?.length) {
    send(ws, { type: "auction:chat_history", auctionId, messages: history });
  } else {
    const dbHistory = await loadChatHistory(auctionId, 50);
    if (dbHistory.length) {
      send(ws, { type: "auction:chat_history", auctionId, messages: dbHistory });
    }
  }
}

function broadcastAuction(auctionId, payload) {
  const room = auctions.get(auctionId);
  if (!room) return;
  if (room.host) send(room.host, payload);
  room.viewers?.forEach((viewerWs) => send(viewerWs, payload));
}

export function notifyAuction(auctionId, payload) {
  broadcastAuction(auctionId, payload);
}

async function loadChatHistory(auctionId, limit = 50) {
  try {
    const { rows } = await pool.query(
      `SELECT id, auction_id, sender_id, sender_name, message, created_at
       FROM auction_messages
       WHERE auction_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [auctionId, limit]
    );
    const normalized = rows
      .map((row) => ({
        type: "auction:chat",
        auctionId: row.auction_id,
        id: row.id,
        clientId: null,
        userId: row.sender_id ? String(row.sender_id) : null,
        author: row.sender_name || "Participante",
        message: row.message,
        timestamp: row.created_at,
      }))
      .reverse();
    chatHistory.set(auctionId, normalized);
    return normalized;
  } catch (e) {
    return [];
  }
}

function appendChat(auctionId, message) {
  if (!auctionId || !message) return;
  if (!chatHistory.has(auctionId)) chatHistory.set(auctionId, []);
  const history = chatHistory.get(auctionId);
  history.push(message);
  if (history.length > 100) {
    history.splice(0, history.length - 100);
  }
}

// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
export function cacheAuctionChatMessage(message) {
  if (!message || !message.auctionId) return;
  appendChat(message.auctionId, message);
}
// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)

async function handleChat(ws, msg = {}) {
  const auctionId = msg.auctionId || ws.auctionId;
  if (!auctionId) return;
  let room = auctions.get(auctionId);
  if (!room) {
    auctions.set(auctionId, { host: null, viewers: new Map() });
    room = auctions.get(auctionId);
  }
  if (!room.viewers.has(String(ws.userId))) {
    room.viewers.set(String(ws.userId), ws);
  }
  const text = (msg.body || msg.message || "").toString().trim();
  if (!text) return;

  const payload = {
    type: "auction:chat",
    auctionId,
    id: msg.id || randomUUID(),
    clientId: msg.clientId || null,
    userId: ws.userId,
    author: ws.displayName || `Usuario ${String(ws.userId).slice(0, 6)}`,
    message: text.slice(0, 500),
    timestamp: new Date().toISOString(),
  };
  // INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
  cacheAuctionChatMessage(payload);
  // FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
  try {
    await pool.query(
      `INSERT INTO auction_messages (auction_id, sender_id, sender_name, message)
       VALUES ($1,$2,$3,$4)`,
      [auctionId, ws.userId || null, ws.displayName || null, payload.message]
    );
  } catch {
    // si falla la inserciÃ³n, igual emitimos el mensaje en vivo
  }
  broadcastAuction(auctionId, payload);
}

export function initWs(server) {
  wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", async (ws, req) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const token = url.searchParams.get("token");
      if (!token) return ws.close();
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const userId = payload?.id;
      if (!userId) return ws.close();
      ws.userId = String(userId);
      ws.displayName = payload?.email || `Usuario ${String(userId).slice(0, 6)}`;
      try {
        const { rows } = await pool.query(
          "SELECT COALESCE(NULLIF(nombre, ''), NULLIF(username, ''), email) AS name FROM users WHERE id=$1 LIMIT 1",
          [userId]
        );
        if (rows?.[0]?.name) ws.displayName = rows[0].name;
      } catch {
        // si falla, seguimos con el displayName por defecto
      }
      if (!clients.has(ws.userId)) clients.set(ws.userId, new Set());
      clients.get(ws.userId).add(ws);

      ws.on("message", async (raw) => {
        let msg = null;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        const { type } = msg || {};
        if (!type) return;
        switch (type) {
          case "auction:join": {
            await joinAuction(ws, { auctionId: msg.auctionId, role: msg.role === "host" ? "host" : "viewer" });
            break;
          }
          case "auction:offer": {
            forwardOffer({ auctionId: msg.auctionId, targetId: msg.targetId, from: ws.userId, sdp: msg.sdp });
            break;
          }
          case "auction:answer": {
            forwardAnswer({ auctionId: msg.auctionId, targetId: msg.targetId, from: ws.userId, sdp: msg.sdp });
            break;
          }
          case "auction:ice": {
            forwardIce({
              auctionId: msg.auctionId,
              targetId: msg.targetId,
              from: ws.userId,
              candidate: msg.candidate,
            });
            break;
          }
          case "auction:chat": {
            await handleChat(ws, msg);
            break;
          }
          default:
            break;
        }
      });

      ws.on("close", () => cleanupSocket(ws));
      ws.on("error", () => cleanupSocket(ws));
    } catch {
      ws.close();
    }
  });
}

export function notifyUsers(userIds, event) {
  broadcastToUsers(userIds, event);
}

// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
export default { initWs, notifyUsers, cacheAuctionChatMessage };
// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)

