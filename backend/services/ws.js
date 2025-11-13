import { WebSocketServer } from 'ws';
import jwt from '../utils/jwt.js';

const clients = new Map(); // userId => Set<WebSocket>
let wss = null;

export function initWs(server) {
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const token = url.searchParams.get('token');
      if (!token) return ws.close();
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const userId = payload?.id;
      if (!userId) return ws.close();
      if (!clients.has(userId)) clients.set(userId, new Set());
      clients.get(userId).add(ws);
      ws.on('close', () => {
        const set = clients.get(userId);
        if (set) { set.delete(ws); if (set.size === 0) clients.delete(userId); }
      });
    } catch {
      ws.close();
    }
  });
}

export function notifyUsers(userIds, event) {
  for (const uid of userIds) {
    const set = clients.get(String(uid));
    if (!set) continue;
    for (const ws of set) {
      try { ws.send(JSON.stringify(event)); } catch {}
    }
  }
}

export default { initWs, notifyUsers };

