import { pool } from "../config/db.js";

export async function logAudit(actorId, action, entity, entityId, payload = null) {
  try {
    await pool.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, payload)
       VALUES ($1, $2, $3, $4, $5)`,
      [actorId || null, action, entity, entityId || null, payload ? JSON.stringify(payload) : null]
    );
  } catch (e) {
    // No romper flujo por auditoría
    // eslint-disable-next-line no-console
    console.warn("Audit log falló:", e?.message || e);
  }
}

