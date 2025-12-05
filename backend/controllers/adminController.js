import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { notify } from "../services/notifications.js";
import { getPlatformUserId } from "../services/platformWalletService.js";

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
      await client.query("UPDATE users SET is_verified = TRUE, kyc_status = 'approved', updated_at=now() WHERE id = $1", [userId]);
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

// --- Disputas: resolución mínima ---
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
    // Transición segura: DISPUTED -> {REFUNDED|RELEASED}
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
    console.error("Error rechazando verificación", e);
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
  const adminId = req.user?.id;
  const { id } = req.params;
  const { status, notes } = req.body || {};
  const allowed = ["pending", "in_review", "paid", "rejected"];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: "Estado inválido para retiro." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const { rows: payoutRows } = await client.query(
      `SELECT * FROM payout_requests WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (payoutRows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Retiro no encontrado." });
    }

    const payout = payoutRows[0];

    if (payout.status === "paid" && status === "paid") {
      await client.query("COMMIT");
      return res.json(payout);
    }

    if (status !== "paid") {
      const { rows: updatedRows } = await client.query(
        `
        UPDATE payout_requests
        SET status = $2,
            notes = $3,
            reviewed_at = CASE
              WHEN $2 IN ('paid', 'rejected') THEN NOW()
              ELSE reviewed_at
            END,
            reviewed_by = CASE
              WHEN $2 IN ('paid', 'rejected') THEN $4
              ELSE reviewed_by
            END
        WHERE id = $1
        RETURNING *
        `,
        [id, status, notes || null, adminId]
      );

      await client.query("COMMIT");

      const updated = updatedRows[0];
      logAudit("ADMIN_PAYOUT_STATUS_CHANGED", {
        admin_id: adminId,
        payout_id: id,
        status_before: payout.status,
        status_after: status,
      });

      return res.json(updated);
    }

    const userId = payout.user_id;
    const amount = Number(payout.amount_clp || 0);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Monto de retiro inválido en payout_requests.");
    }

    const { rows: userRows } = await client.query(
      `SELECT id, wallet_balance_clp FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );

    if (userRows.length === 0) {
      throw new Error("Usuario asociado al retiro no existe.");
    }

    const currentBalance = Number(userRows[0].wallet_balance_clp || 0);
    const newBalance = currentBalance - amount;

    await client.query(
      `
      UPDATE users
      SET wallet_balance_clp = $2
      WHERE id = $1
      `,
      [userId, newBalance]
    );

    await client.query(
      `
      INSERT INTO wallet_transactions (
        user_id,
        type,
        amount_clp,
        reference,
        note,
        created_at
      ) VALUES (
        $1,
        'PAYOUT_WITHDRAWAL',
        $2,
        $3,
        'Retiro pagado por administrador',
        NOW()
      )
      `,
      [userId, -amount, `payout:${id}`]
    );

    const { rows: updatedRows } = await client.query(
      `
      UPDATE payout_requests
      SET status = 'paid',
          notes = $3,
          reviewed_at = NOW(),
          reviewed_by = $2
      WHERE id = $1
      RETURNING *
      `,
      [id, adminId, notes || null]
    );

    await client.query("COMMIT");

    const updated = updatedRows[0];

    logAudit("ADMIN_PAYOUT_MARK_PAID", {
      admin_id: adminId,
      payout_id: id,
      amount_clp: amount,
      old_status: payout.status,
      new_status: "paid",
    });

    try {
      await notify(updated.user_id, "PAYOUT_PAID", { amount: updated.amount_clp });
    } catch {
      /* ignore notification errors */
    }

    return res.json(updated);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    console.error('Error actualizando retiro', err);
    return res.status(500).json({ message: 'No se pudo actualizar el retiro' });
  } finally {
    client.release();
  }
}

export async function adminPlatformFinanceSummary(req, res) {
  try {
    const platformId = await getPlatformUserId(pool);
    const { rows: balanceRows } = await pool.query(
      "SELECT wallet_balance_clp FROM users WHERE id=$1",
      [platformId]
    );
    const { rows: aggRows } = await pool.query(
      `SELECT
          COALESCE(SUM(CASE WHEN type='PLATFORM_ORDER_CHARGE' THEN amount_clp ELSE 0 END),0) AS total_order_charges,
          COALESCE(SUM(CASE WHEN type='PLATFORM_PAYOUT_SELLER' THEN ABS(amount_clp) ELSE 0 END),0) AS total_payouts_sellers,
          COALESCE(SUM(CASE WHEN type='PLATFORM_REFUND_BUYER' THEN ABS(amount_clp) ELSE 0 END),0) AS total_refunds_buyers,
          COALESCE(SUM(CASE WHEN type='PLATFORM_PLATFORM_FEE' THEN amount_clp ELSE 0 END),0) AS total_platform_fee
       FROM wallet_transactions
       WHERE user_id = $1`,
      [platformId]
    );
    const agg = aggRows[0] || {};
    const orderCharges = Number(agg.total_order_charges || 0);
    const payouts = Math.abs(Number(agg.total_payouts_sellers || 0));
    const refunds = Math.abs(Number(agg.total_refunds_buyers || 0));
    const legacyPlatformFee = Number(agg.total_platform_fee || 0);
    const derivedPlatformFee = orderCharges - payouts - refunds;
    const platformFee = legacyPlatformFee !== 0 ? legacyPlatformFee : derivedPlatformFee;
    return res.json({
      platform_user_id: platformId,
      current_balance_clp: Number(balanceRows[0]?.wallet_balance_clp || 0),
      balance_clp: Number(balanceRows[0]?.wallet_balance_clp || 0),
      totals: {
        order_charges: orderCharges,
        total_charged_to_buyers: orderCharges,
        payouts_to_sellers: payouts,
        total_paid_to_sellers: payouts,
        refunds_to_buyers: refunds,
        total_refunded_to_buyers: refunds,
        platform_fee: platformFee,
      },
    });
  } catch (err) {
    console.error("Error obteniendo resumen plataforma", err);
    return res.status(500).json({ message: "No se pudo obtener el resumen" });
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
