import { WebSocketServer } from "ws";
import jwt from "../utils/jwt.js";

const clients = new Map(); // userId => Set<ws>
const auctions = new Map(); // auctionId => { host: ws|null, viewers: Map<userId, ws> }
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

function joinAuction(ws, { auctionId, role }) {
  if (!auctionId) return;
  if (!auctions.has(auctionId)) {
    auctions.set(auctionId, { host: null, viewers: new Map() });
  }
  const room = auctions.get(auctionId);
  ws.auctionId = auctionId;
  if (role === "host") {
    room.host = ws;
    // Notificar a espectadores que llegó host
    room.viewers.forEach((viewerWs) => send(viewerWs, { type: "auction:host_ready", auctionId }));
  } else {
    room.viewers.set(String(ws.userId), ws);
    // Notificar al host que llegó un viewer
    if (room.host) {
      send(room.host, { type: "auction:viewer_joined", auctionId, viewerId: ws.userId });
    }
  }
}

export function initWs(server) {
  wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const token = url.searchParams.get("token");
      if (!token) return ws.close();
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const userId = payload?.id;
      if (!userId) return ws.close();
      ws.userId = String(userId);
      if (!clients.has(ws.userId)) clients.set(ws.userId, new Set());
      clients.get(ws.userId).add(ws);

      ws.on("message", (raw) => {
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
            joinAuction(ws, { auctionId: msg.auctionId, role: msg.role === "host" ? "host" : "viewer" });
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

export default { initWs, notifyUsers };

