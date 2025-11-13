// errorHandler.js - Middleware de errores con RFC7807-like (ESM)
import crypto from 'node:crypto';

function genId() {
  try { return crypto.randomUUID(); } catch { return Math.random().toString(36).slice(2); }
}

export function withRequestId(req, res, next) {
  const id = req.headers['x-request-id'] || genId();
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  const problem = {
    type: err.type || 'about:blank',
    title: err.title || 'Error de aplicación',
    status,
    detail: err.message || 'Se produjo un error inesperado.',
    instance: req.originalUrl,
    requestId: req.requestId,
  };
  if (err.errors) problem.errors = err.errors;
  // Log mínimo (usa tu logger si existe)
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', requestId: req.requestId, problem }));
  res.status(status).json(problem);
}

export default { withRequestId, errorHandler };

