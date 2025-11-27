import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { notify } from "../services/notifications.js";

const sanitizeUserRow = (row) => ({
  id: row.id,
  nombre: row.nombre,
  email: row.email,
  username: row.username,
  role: row.role,
  status: row.status,
  is_verified: row.is_verified,
  is_superadmin: row.is_superadmin,
  kyc_status: row.kyc_status,
  created_at: row.created_at,
});

export const adminListUsers = async (req, res) => {
  const { search = "", role, status, page = 1 } = req.query;

  const limit = 20;
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (pageNum - 1) * limit;

  const filters = [];
  const values = [];
  let i = 1;

  if (search) {
    filters.push(`(LOWER(nombre) LIKE $${i} OR LOWER(username) LIKE $${i} OR LOWER(email) LIKE $${i})`);
    values.push(`%${String(search).toLowerCase()}%`);
    i += 1;
  }
  if (role) {
    filters.push(`role = $${i}`);
    values.push(role);
    i += 1;
  }
  if (status) {
    filters.push(`status = $${i}`);
    values.push(status);
    i += 1;
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, kyc_status, created_at,
              COUNT(*) OVER() AS total
       FROM users
       ${where}
       ORDER BY created_at DESC
       LIMIT $${i}
       OFFSET $${i + 1}`,
      [...values, limit, offset]
    );

    const total = rows[0]?.total ? Number(rows[0].total) : 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.json({
      items: rows.map(sanitizeUserRow),
      meta: { page: pageNum, totalPages, totalItems: total },
    });
  } catch (e) {
    console.error("Error listando usuarios", e);
    return res.status(500).json({ message: "No se pudo listar usuarios" });
  }
};

export const adminCreateUser = async (req, res) => {
  const { nombre, email, password, role = "user", status = "active", isVerified = false, isSuperadmin = false } = req.body;
  const normalizedEmail = (email || "").trim().toLowerCase();
  if (!email || !password) return res.status(400).json({ message: "Correo y contraseÃ±a son obligatorios" });
  try {
    const hash = await bcrypt.hash(password, 10);
    // Auto username from nombre/email
    let base = (nombre || email.split("@")[0] || "user").toString().trim().toLowerCase().replace(/\s+/g, "_").slice(0, 24);
    if (!base) base = `user_${Math.random().toString(36).slice(2, 6)}`;
    let username = base;
    for (let j = 0; j < 5; j += 1) {
      const { rows: exists } = await pool.query("SELECT 1 FROM users WHERE username = $1", [username]);
      if (exists.length === 0) break;
      username = `${base}_${Math.random().toString(36).slice(2, 5)}`;
    }

    const { rows } = await pool.query(
      `INSERT INTO users (nombre, email, password_hash, username, role, status, is_verified, is_superadmin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, nombre, email, username, role, status, is_verified, is_superadmin, created_at`,
      [nombre || null, normalizedEmail, hash, username, role, status, Boolean(isVerified), Boolean(isSuperadmin)]
    );

    const created = sanitizeUserRow(rows[0]);
    await logAudit(req.user?.id, "create_user", "users", created.id, { role: created.role, status: created.status });
    return res.status(201).json(created);
  } catch (e) {
    console.error("Error creando usuario", e);
    if (e?.code === '23505') return res.status(409).json({ message: "Usuario ya existe" });
    return res.status(500).json({ message: "No se pudo crear usuario" });
  }
};

export const adminUpdateUser = async (req, res) => {
  const { id } = req.params;
  const { role, status, isVerified, isSuperadmin } = req.body;

  // Solo superadmin puede tocar superadmin o promover a admin
  const actor = req.user || {};
  if ((isSuperadmin !== undefined || role === 'admin') && !actor.isSuperadmin) {
    return res.status(403).json({ message: "Solo superadmin puede asignar admin/superadmin" });
  }

  const sets = [];
  const values = [];
  let i = 1;
  if (role) { sets.push(`role = $${i}`); values.push(role); i += 1; }
  if (status) { sets.push(`status = $${i}`); values.push(status); i += 1; }
  if (isVerified !== undefined) { sets.push(`is_verified = $${i}`); values.push(Boolean(isVerified)); i += 1; }
  if (isSuperadmin !== undefined) { sets.push(`is_superadmin = $${i}`); values.push(Boolean(isSuperadmin)); i += 1; }
  if (sets.length === 0) return res.status(400).json({ message: "Sin cambios" });

  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(", ")}
       WHERE id = $${i}
       RETURNING id, nombre, email, username, role, status, is_verified, is_superadmin, created_at`,
      [...values, id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const updated = sanitizeUserRow(rows[0]);
    await logAudit(req.user?.id, "update_user", "users", updated.id, { role: updated.role, status: updated.status, is_verified: updated.is_verified, is_superadmin: updated.is_superadmin });
    return res.json(updated);
  } catch (e) {
    console.error("Error actualizando usuario", e);
    return res.status(500).json({ message: "No se pudo actualizar usuario" });
  }
};

export const adminSuspendUser = async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query(
      `UPDATE users SET status = 'suspended' WHERE id = $1
       RETURNING id, nombre, email, username, role, status, is_verified, is_superadmin, created_at`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const suspended = sanitizeUserRow(rows[0]);
    await logAudit(req.user?.id, "suspend_user", "users", suspended.id, { status: suspended.status });
    return res.json(suspended);
  } catch (e) {
    console.error("Error suspendiendo usuario", e);
    return res.status(500).json({ message: "No se pudo suspender usuario" });
  }
};

export const adminListVerifications = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT v.id, v.user_id, v.payload, v.status, v.created_at, u.email
       FROM verification_requests v
       JOIN users u ON u.id = v.user_id
       WHERE v.status = 'pending'
       ORDER BY v.created_at DESC`
    );
    return res.json(rows);
  } catch (e) {
    console.error("Error listando verificaciones", e);
    return res.status(500).json({ message: "No se pudo listar verificaciones" });
  }
};

export const adminApproveVerification = async (req, res) => {
  const { id } = req.params;
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("UPDATE verification_requests SET status = 'approved', decided_at = now() WHERE id = $1 RETURNING user_id", [id]);
      if (rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Solicitud no encontrada" });
      }
      const userId = rows[0].user_id;
      await client.query("UPDATE users SET is_verified = TRUE WHERE id = $1", [userId]);
      await client.query("COMMIT");
      await logAudit(req.user?.id, "approve_verification", "verification_requests", id, { userId });
      return res.json({ ok: true });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (e) {
    console.error("Error aprobando verificaciÃ³n", e);
    return res.status(500).json({ message: "No se pudo aprobar" });
  }
};

// --- Disputas: resoluciÃ³n mÃ­nima ---
export async function resolveDispute(req, res, next) {
  const adminId = req.user.id;
  const { id } = req.params;
  const { result } = req.body || {}; // 'RESOLVED_BUYER' | 'RESOLVED_SELLER'
  try {
    if (!['RESOLVED_BUYER','RESOLVED_SELLER'].includes(result)) {
      const e = new Error('Resultado inválido'); e.status=422; throw e;
    }
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (o.status !== 'DISPUTED') { const e = new Error('La orden no está en disputa'); e.status=409; throw e; }

    let nextStatus = (result === 'RESOLVED_BUYER') ? 'REFUNDED' : 'RELEASED';
    // TransiciÃ³n segura: DISPUTED -> {REFUNDED|RELEASED}
    const isAllowed = ['REFUNDED','RELEASED'].includes(nextStatus);
    if (!isAllowed) { const e = new Error('Transición no permitida'); e.status=409; throw e; }

    const upd = await pool.query('UPDATE orders SET status=$1, updated_at=now() WHERE id=$2 RETURNING *', [nextStatus, id]);
    await logAudit(adminId, 'DISPUTE_RESOLVE', 'order', Number(id), { result });
    // Notificar a ambas partes
    try {
      const { rows } = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [id]);
      if (rows.length) {
        const { buyer_id, seller_id } = rows[0];
        await notify(buyer_id, 'DISPUTE_RESOLVE', { order_id: Number(id), result, status: nextStatus });
        await notify(seller_id, 'DISPUTE_RESOLVE', { order_id: Number(id), result, status: nextStatus });
      }
    } catch {}
    return res.json(upd.rows[0]);
  } catch (e) { next(e); }
}

export async function adminOrderMessages(req, res, next) {
  try {
    const { id } = req.params;
    const q = await pool.query('SELECT 1 FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) return res.status(404).json({ message: 'Orden no encontrada' });
    const { rows } = await pool.query('SELECT id, sender_id, body, image_url, created_at FROM order_messages WHERE order_id=$1 ORDER BY created_at ASC', [id]);
    return res.json(rows);
  } catch (e) { return res.status(500).json({ message: 'No se pudo obtener mensajes' }); }
}

export const adminRejectVerification = async (req, res) => {
  const { id } = req.params;
  try {
    const { rowCount } = await pool.query("UPDATE verification_requests SET status = 'rejected', decided_at = now() WHERE id = $1", [id]);
    if (rowCount === 0) return res.status(404).json({ message: "Solicitud no encontrada" });
    await logAudit(req.user?.id, "reject_verification", "verification_requests", id, null);
    return res.json({ ok: true });
  } catch (e) {
    console.error("Error rechazando verificaciÃ³n", e);
    return res.status(500).json({ message: "No se pudo rechazar" });
  }
};
export async function adminListPayoutRequests(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT pr.*, COALESCE(u.nombre, u.username, u.email) AS seller_name
       FROM payout_requests pr
       JOIN users u ON u.id = pr.user_id
       ORDER BY pr.created_at DESC
       LIMIT 200`
    );
    return res.json(rows);
  } catch (err) {
    console.error('Error listando retiros', err);
    return res.status(500).json({ message: 'No se pudo listar retiros' });
  }
}

export async function adminUpdatePayoutStatus(req, res, next) {
  const { id } = req.params;
  const { status, notes } = req.body || {};
  const allowed = new Set(['pending', 'in_review', 'paid', 'rejected']);
  if (!allowed.has(status)) {
    return res.status(422).json({ message: 'Estado inválido' });
  }
  try {
    const current = await pool.query('SELECT * FROM payout_requests WHERE id=$1', [id]);
    if (current.rowCount === 0) return res.status(404).json({ message: 'Retiro no existe' });
    const update = await pool.query(
      `UPDATE payout_requests
       SET status=$2,
           notes=$3,
           reviewed_at = CASE WHEN $2 IN ('paid','rejected') THEN now() ELSE reviewed_at END,
           reviewed_by = CASE WHEN $2 IN ('paid','rejected') THEN $4 ELSE reviewed_by END
       WHERE id=$1 RETURNING *`,
      [id, status, notes || null, req.user.id]
    );
    if (status === 'paid') {
      try { await notify(update.rows[0].user_id, 'PAYOUT_PAID', { amount: update.rows[0].amount_clp }); } catch {}
    }
    return res.json(update.rows[0]);
  } catch (err) {
    console.error('Error actualizando retiro', err);
    return res.status(500).json({ message: 'No se pudo actualizar el retiro' });
  }
}

export async function adminUpdateKycStatus(req, res, next) {
  const { id } = req.params;
  const { status } = req.body || {};
  const allowed = new Set(['approved', 'rejected', 'pending_review', 'not_submitted']);
  if (!allowed.has(status)) {
    return res.status(422).json({ message: 'Estado de KYC inválido' });
  }
  try {
    const { rows } = await pool.query(
      'UPDATE users SET kyc_status=$2, updated_at=now() WHERE id=$1 RETURNING id, nombre, kyc_status',
      [id, status]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Usuario no encontrado' });
    await logAudit(req.user?.id, 'KYC_UPDATE', 'users', id, { status });
    return res.json(rows[0]);
  } catch (err) {
    console.error('Error actualizando KYC', err);
    return res.status(500).json({ message: 'No se pudo actualizar KYC' });
  }
}
