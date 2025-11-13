// rateLimit.js - Rate limit en memoria por IP y ruta (simple, ESM)
const buckets = new Map();

export function rateLimit({ windowMs = 60_000, max = 30 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const entry = buckets.get(key) || { count: 0, reset: now + windowMs };
    if (now > entry.reset) { entry.count = 0; entry.reset = now + windowMs; }
    entry.count += 1;
    buckets.set(key, entry);
    if (entry.count > max) {
      const err = new Error('Demasiadas solicitudes, intente más tarde.');
      err.status = 429;
      return next(err);
    }
    return next();
  };
}

export default { rateLimit };

