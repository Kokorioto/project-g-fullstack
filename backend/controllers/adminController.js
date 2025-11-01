import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

const sanitizeUserRow = (row) => ({
  id: row.id,
  nombre: row.nombre,
  email: row.email,
  username: row.username,
  role: row.role,
  status: row.status,
  is_verified: row.is_verified,
  is_superadmin: row.is_superadmin,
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
      `SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, created_at,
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
  if (!email || !password) return res.status(400).json({ message: "Correo y contraseña son obligatorios" });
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
      [nombre || null, email, hash, username, role, status, Boolean(isVerified), Boolean(isSuperadmin)]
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
    console.error("Error aprobando verificación", e);
    return res.status(500).json({ message: "No se pudo aprobar" });
  }
};

export const adminRejectVerification = async (req, res) => {
  const { id } = req.params;
  try {
    const { rowCount } = await pool.query("UPDATE verification_requests SET status = 'rejected', decided_at = now() WHERE id = $1", [id]);
    if (rowCount === 0) return res.status(404).json({ message: "Solicitud no encontrada" });
    await logAudit(req.user?.id, "reject_verification", "verification_requests", id, null);
    return res.json({ ok: true });
  } catch (e) {
    console.error("Error rechazando verificación", e);
    return res.status(500).json({ message: "No se pudo rechazar" });
  }
};
