import { pool } from "../config/db.js";
import { canTransition } from "../services/orderState.js";
import { logAudit } from "../utils/audit.js";
import { notify } from "../services/notifications.js";
import { notifyUsers } from "../services/ws.js";
import { insertSystemMessage } from "../services/orderMessages.js";
import { withFeeBreakdown } from "../utils/pricing.js";
import { creditPlatform, debitPlatform } from "../services/platformWalletService.js";
import { releaseToSeller } from "../services/orderPayoutService.js";

const ALLOWED_OPEN_STATUSES = new Set(["PAID_HELD", "DELIVERY_IN_PROGRESS", "DELIVERED_BY_SELLER"]);

const isAdminUser = (user) =>
  user?.isSuperadmin || user?.role === "admin" || user?.role === "moderator";

async function notifySupportTeam(type, payload) {
  const { rows } = await pool.query(
    "SELECT id FROM users WHERE role IN ('admin','moderator') OR is_superadmin=TRUE"
  );
  await Promise.all(rows.map((row) => notify(row.id, type, payload)));
}

export async function createDispute(req, res, next) {
  const userId = req.user.id;
  const { order_id, reason } = req.body || {};
  if (!order_id) return res.status(422).json({ message: "order_id requerido" });
  if (!reason || String(reason).trim().length === 0) {
    return res.status(422).json({ message: "reason es requerido" });
  }

  const normalizedReason = String(reason).trim().slice(0, 500);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const order = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [order_id]);
    if (order.rowCount === 0) {
      throw Object.assign(new Error("Orden no existe"), { status: 404 });
    }
    const o = order.rows[0];
    const isBuyer = String(o.buyer_id) === String(userId);
    const isSeller = String(o.seller_id) === String(userId);
    if (!isBuyer && !isSeller) {
      throw Object.assign(new Error("No autorizado"), { status: 403 });
    }
    if (!ALLOWED_OPEN_STATUSES.has(o.status)) {
      throw Object.assign(
        new Error("Solo puedes disputar órdenes en estados de pago retenido o entrega"),
        { status: 409 }
      );
    }

    const existing = await client.query("SELECT id FROM disputes WHERE order_id=$1", [order_id]);
    if (existing.rowCount > 0) {
      throw Object.assign(new Error("La orden ya tiene una disputa abierta"), { status: 409 });
    }

    if (!canTransition(o.status, "DISPUTED")) {
      throw Object.assign(new Error(`No se puede disputar en estado ${o.status}`), { status: 409 });
    }

    const dispute = await client.query(
      `INSERT INTO disputes(order_id, buyer_id, seller_id, reason, opened_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [order_id, o.buyer_id, o.seller_id, normalizedReason, userId]
    );

    await client.query(
      `UPDATE orders SET status='DISPUTED', updated_at=now() WHERE id=$1`,
      [order_id]
    );

    const actorLabel = isBuyer ? "comprador" : "vendedor";
    const systemMessage = await insertSystemMessage(
      client,
      order_id,
      userId,
      `El ${actorLabel} abrió una disputa: ${normalizedReason}`
    );

    await client.query(
      `INSERT INTO dispute_events(dispute_id, action, performed_by, metadata)
       VALUES ($1,'OPENED',$2,$3)`,
      [
        dispute.rows[0].id,
        userId,
        JSON.stringify({ reason: normalizedReason, actor: isBuyer ? "buyer" : "seller" }),
      ]
    );

    await client.query("COMMIT");

    await logAudit(userId, "DISPUTE_OPEN", "order", order_id, { reason: normalizedReason });
    const opponentId = isBuyer ? o.seller_id : o.buyer_id;
    try {
      const notifPayload = {
        order_id,
        dispute_id: dispute.rows[0].id,
        dispute_status: "OPEN",
      };
      await notify(opponentId, "DISPUTE_OPEN", notifPayload);
      await notifySupportTeam("DISPUTE_OPEN", notifPayload);
      notifyUsers([o.buyer_id, o.seller_id], {
        type: "ORDER_MESSAGE",
        order_id,
        message: systemMessage,
      });
    } catch {
      // ignore notification failures
    }
    return res.status(201).json(dispute.rows[0]);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

export async function getDispute(req, res, next) {
  try {
    const { id } = req.params;
    const dispute = await pool.query(
      `SELECT d.*, o.status AS order_status,
              COALESCE(m.nombre, m.username, m.email) AS moderator_name
       FROM disputes d
       JOIN orders o ON o.id = d.order_id
       LEFT JOIN users m ON m.id = d.moderator_id
       WHERE d.id=$1`,
      [id]
    );
    if (dispute.rowCount === 0) {
      return res.status(404).json({ message: "Disputa no existe" });
    }
    const row = dispute.rows[0];
    const user = req.user;
    const isAdmin = user?.isSuperadmin || user?.role === "admin" || user?.role === "moderator";
    const isParty =
      String(row.buyer_id) === String(user?.id) ||
      String(row.seller_id) === String(user?.id);
    if (!isAdmin && !isParty) {
      return res.status(403).json({ message: "No autorizado" });
    }

    const events = await pool.query(
      `SELECT id, action, performed_by, metadata, created_at
       FROM dispute_events
       WHERE dispute_id=$1
       ORDER BY created_at ASC`,
      [id]
    );
    return res.json({ ...row, events: events.rows });
  } catch (err) {
    next(err);
  }
}

export async function listDisputes(req, res, next) {
  try {
    const { status, dispute_id } = req.query || {};
    const values = [];
    const conditions = [];
    if (dispute_id) {
      values.push(dispute_id);
      conditions.push(`d.id = $${values.length}`);
    }
    if (status) {
      const normalized = String(status).trim().toUpperCase();
      values.push(normalized);
      conditions.push(`UPPER(d.status::text) = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await pool.query(
      `SELECT d.*, o.status AS order_status,
              COALESCE(m.nombre, m.username, m.email) AS moderator_name,
              COALESCE(b.nombre, b.username, b.email) AS buyer_name,
              COALESCE(s.nombre, s.username, s.email) AS seller_name
       FROM disputes d
       JOIN orders o ON o.id = d.order_id
       LEFT JOIN users m ON m.id = d.moderator_id
       LEFT JOIN users b ON b.id = d.buyer_id
       LEFT JOIN users s ON s.id = d.seller_id
       ${where}
       ORDER BY d.created_at DESC
       LIMIT 200`,
      values
    );
    return res.json(rows.rows);
  } catch (err) {
    next(err);
  }
}

export async function resolveDispute(req, res, next) {
  const adminId = req.user.id;
  const { id } = req.params;
  const { decision, resolution_note } = req.body || {};
  if (!["buyer_win", "seller_win"].includes(decision)) {
    return res.status(422).json({ message: "decision inválida" });
  }
  const note = resolution_note ? String(resolution_note).slice(0, 1000) : null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dispute = await client.query("SELECT * FROM disputes WHERE id=$1 FOR UPDATE", [id]);
    if (dispute.rowCount === 0) {
      throw Object.assign(new Error("Disputa no existe"), { status: 404 });
    }
    const d = dispute.rows[0];
    const statusNormalized = String(d.status || "OPEN").trim().toUpperCase();
    if (statusNormalized !== "OPEN") {
      throw Object.assign(new Error(`La disputa ya fue resuelta (estado ${d.status || "desconocido"})`), {
        status: 409,
      });
    }
    if (d.moderator_id && String(d.moderator_id) !== String(adminId) && !req.user.isSuperadmin) {
      throw Object.assign(new Error("Otro moderador tiene este caso"), { status: 409 });
    }

    const order = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [d.order_id]);
    const o = order.rows[0];
    const decisionStatus = decision === "buyer_win" ? "BUYER_WIN" : "SELLER_WIN";
    const targetOrderStatus = decision === "buyer_win" ? "REFUNDED" : "RELEASED";
    if (!canTransition(o.status, targetOrderStatus)) {
      throw Object.assign(
        new Error(`No se puede mover la orden a ${targetOrderStatus} desde ${o.status}`),
        { status: 409 }
      );
    }

    const amounts = withFeeBreakdown(o);
    const buyerTotal = Number(o.buyer_total ?? amounts?.buyer_total ?? amounts?.total ?? o.total_clp ?? 0);
    const sellerAmount = Number(o.seller_amount ?? amounts?.seller_amount ?? amounts?.base_amount ?? 0);
    const commissionTotal = Number(amounts?.commission_fee ?? 0) + Number(amounts?.commission_vat ?? 0);
    const updatedDispute = await client.query(
      `UPDATE disputes
       SET status=$2, resolution=$3, updated_at=now()
       WHERE id=$1
       RETURNING *`,
      [id, decisionStatus, note]
    );

    await client.query(
      `UPDATE orders SET status=$2, updated_at=now() WHERE id=$1`,
      [d.order_id, targetOrderStatus]
    );

    if (decision === "buyer_win" && buyerTotal > 0) {
      await client.query(
        `UPDATE users SET wallet_balance_clp = wallet_balance_clp + $1, updated_at=now() WHERE id=$2`,
        [buyerTotal, d.buyer_id]
      );
      await client.query(
        `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
         VALUES ($1,$2,$3,$4,$5)`,
        [d.buyer_id, "DISPUTE_REFUND", buyerTotal, d.order_id, "Reembolso por disputa"]
      );
      await debitPlatform({
        client,
        amount: buyerTotal,
        type: "PLATFORM_REFUND_BUYER",
        reference: `order:${d.order_id}`,
        note: "Reembolso por disputa a favor del comprador",
      });
    } else if (decision === "seller_win" && sellerAmount > 0) {
      await releaseToSeller({
        client,
        order: o,
        actorId: adminId,
        status: targetOrderStatus,
        walletTxType: "DISPUTE_RELEASE",
        sellerNote: "Liberación por disputa",
        confirmationFlag: null,
      });
    }

    const systemMessage = await insertSystemMessage(
      client,
      d.order_id,
      adminId,
      decision === "buyer_win"
        ? "El moderador resolvió la disputa a favor del comprador."
        : "El moderador resolvió la disputa a favor del vendedor."
    );

    await client.query(
      `INSERT INTO dispute_events(dispute_id, action, performed_by, metadata)
       VALUES ($1,$2,$3,$4)`,
      [
        id,
        decision === "buyer_win" ? "RESOLVED_BUYER" : "RESOLVED_SELLER",
        adminId,
        JSON.stringify({ note: note || null }),
      ]
    );

    await client.query("COMMIT");

    await logAudit(adminId, "DISPUTE_RESOLVE", "order", d.order_id, {
      decision,
      note,
    });
    try {
      await notify(d.buyer_id, "DISPUTE_RESOLVED", {
        dispute_id: d.id,
        decision,
        dispute_status: decisionStatus,
      });
      await notify(d.seller_id, "DISPUTE_RESOLVED", {
        dispute_id: d.id,
        decision,
        dispute_status: decisionStatus,
      });
      notifyUsers([d.buyer_id, d.seller_id], {
        type: "ORDER_MESSAGE",
        order_id: d.order_id,
        message: systemMessage,
      });
    } catch {}

    return res.json(updatedDispute.rows[0]);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

export async function assignDisputeModerator(req, res, next) {
  const adminId = req.user.id;
  const isSuperadmin = req.user.isSuperadmin;
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dispute = await client.query("SELECT * FROM disputes WHERE id=$1 FOR UPDATE", [id]);
    if (dispute.rowCount === 0) {
      throw Object.assign(new Error("Disputa no existe"), { status: 404 });
    }
    const d = dispute.rows[0];
    const statusNormalized = String(d.status || "OPEN").trim().toUpperCase();
    if (statusNormalized !== "OPEN") {
      throw Object.assign(new Error(`La disputa ya está cerrada (estado ${d.status || "desconocido"})`), {
        status: 409,
      });
    }
    if (d.moderator_id && String(d.moderator_id) !== String(adminId) && !isSuperadmin) {
      throw Object.assign(new Error("Otro moderador ya tomó este caso"), { status: 409 });
    }

    const { rows: adminRows } = await client.query(
      "SELECT COALESCE(nombre, username, email) AS display_name FROM users WHERE id=$1",
      [adminId]
    );
    const displayName = adminRows[0]?.display_name || "Moderador";

    const updated = await client.query(
      `UPDATE disputes
       SET moderator_id=$2, moderator_joined_at=now()
       WHERE id=$1
       RETURNING *`,
      [id, adminId]
    );

    await client.query(
      `INSERT INTO dispute_events(dispute_id, action, performed_by, metadata)
       VALUES ($1,'MODERATOR_ASSIGNED',$2,$3)`,
      [id, adminId, JSON.stringify({ moderator_id: adminId })]
    );

    const systemMessage = await insertSystemMessage(
      client,
      d.order_id,
      adminId,
      `${displayName} se unió al chat como mediador.`
    );

    await client.query("COMMIT");

    try {
      await notify(d.buyer_id, "DISPUTE_MODERATOR_ASSIGNED", {
        dispute_id: d.id,
        moderator: displayName,
        dispute_status: updated.rows[0].status,
      });
      await notify(d.seller_id, "DISPUTE_MODERATOR_ASSIGNED", {
        dispute_id: d.id,
        moderator: displayName,
        dispute_status: updated.rows[0].status,
      });
      notifyUsers([d.buyer_id, d.seller_id], {
        type: "ORDER_MESSAGE",
        order_id: d.order_id,
        message: systemMessage,
      });
    } catch {}

    return res.json({
      ...updated.rows[0],
      moderator_name: displayName,
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

export default {
  createDispute,
  getDispute,
  listDisputes,
  resolveDispute,
  assignDisputeModerator,
};
