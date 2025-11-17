import crypto from 'node:crypto';
import { pool } from '../config/db.js';

const PG_RELATION_MISSING = '42P01';

function isMissingRelation(err) {
  return err?.code === PG_RELATION_MISSING;
}

// Requiere header "Idempotency-Key" en POST (cliente)
export async function idempotency(req, res, next) {
  if (req.method !== 'POST') return next();
  const key = req.headers['idempotency-key'];
  if (!key) return next(); // recomendado pero no forzado

  try {
    const endpoint = req.originalUrl;
    const row = await pool.query('SELECT * FROM idempotency_keys WHERE key=$1 AND endpoint=$2', [key, endpoint]);
    if (row.rowCount > 0 && row.rows[0].response_hash) {
      const err = new Error('Solicitud duplicada (idempotencia).');
      err.status = 409;
      throw err;
    }
    // En este entorno, idempotency_keys.user_id es BIGINT; evitamos incompatibilidad (UUID) usando NULL
    await pool.query(
      'INSERT INTO idempotency_keys(key, endpoint, user_id) VALUES ($1,$2,NULL) ON CONFLICT DO NOTHING',
      [key, endpoint]
    );
    req._idemKey = key;
    return next();
  } catch (e) {
    if (isMissingRelation(e)) {
      console.warn('Idempotency saltada: tabla idempotency_keys no existe');
      return next();
    }
    return next(e);
  }
}

// Helper para guardar hash del resultado al final
export async function finalizeIdempotency(key, endpoint, payload) {
  try {
    if (!key) return;
    const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    await pool.query(
      'UPDATE idempotency_keys SET response_hash=$1 WHERE key=$2 AND endpoint=$3',
      [hash, key, endpoint]
    );
  } catch (e) {
    if (isMissingRelation(e)) {
      console.warn('Idempotency finalize ignorado: tabla idempotency_keys no existe');
      return;
    }
    // eslint-disable-next-line no-console
    console.error('idem_finalize_error', e.message);
  }
}

export default { idempotency, finalizeIdempotency };
