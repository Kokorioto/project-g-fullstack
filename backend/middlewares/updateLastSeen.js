import { pool } from "../config/db.js";

const TOUCH_COOLDOWN_MS = 60_000; // evita escribir en BD en cada request; solo una vez por minuto por usuario
const lastTouchCache = new Map();

// Un usuario se considera online si interactuo en los ultimos 3 minutos (ventana corta para reflejar actividad real)
export const ONLINE_WINDOW_MINUTES = 3;

export const updateLastSeen = async (req, _res, next) => {
  const userId = req?.user?.id;
  if (!userId) return next();
  const now = Date.now();
  const lastTouch = lastTouchCache.get(userId) || 0;
  if (now - lastTouch < TOUCH_COOLDOWN_MS) {
    return next();
  }
  try {
    await pool.query("UPDATE users SET last_seen_at = now() WHERE id = $1", [userId]);
    lastTouchCache.set(userId, now);
  } catch (err) {
    // Si falla la escritura no interrumpimos la request; la presencia se reintentara en el siguiente ciclo
    console.warn("No se pudo actualizar last_seen_at", err?.message || err);
  }
  return next();
};

