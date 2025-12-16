import { pool } from '../config/db.js';
import { notify } from '../services/notifications.js';
import { notifyUsers } from '../services/ws.js';
import { toPublicUrl } from '../utils/uploads.js';
import { insertSystemMessage } from '../services/orderMessages.js';
import { isS3Enabled, buildS3Key, putObject } from '../services/s3Service.js';

const isAdminUser = (user) =>
  user?.isSuperadmin || user?.role === 'admin' || user?.role === 'moderator';
const USE_S3 = isS3Enabled();

const buildChatImageUrl = async (req, file) => {
  if (!file) return null;
  if (USE_S3 && file.buffer) {
    const key = buildS3Key('chat', file.originalname || 'image');
    await putObject({
      key,
      body: file.buffer,
      contentType: file.mimetype || undefined,
    });
    return toPublicUrl(req, `/${key}`);
  }
  if (file.path) {
    return toPublicUrl(req, file.path);
  }
  return null;
};

export async function resolveChatAccess(orderId, user) {
  const { rows } = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [orderId]);
  if (rows.length === 0) {
    return { order: null };
  }
  const order = rows[0];
  const isBuyer = String(order.buyer_id) === String(user.id);
  const isSeller = String(order.seller_id) === String(user.id);
  const hasBypass = Boolean(user?.isSuperadmin);
  const isSupport = isAdminUser(user);
  let isModerator = false;

  if (!isBuyer && !isSeller) {
    const { rows: disputeRows } = await pool.query(
      "SELECT id, moderator_id, status FROM disputes WHERE order_id=$1 AND status IN ('OPEN','open','Open')",
      [orderId]
    );
    const disputeRow = disputeRows[0] || null;
    const moderatorId = disputeRow?.moderator_id || null;
    if (moderatorId && String(moderatorId) === String(user.id)) {
      isModerator = true;
    }
  }

  // Permitir acceso a comprador, vendedor, moderador asignado o superadmin.
  // Soporte no asignado debe aceptar la disputa primero desde el panel.
  const allow = isBuyer || isSeller || isModerator || hasBypass || isSupport;
  return { order, isBuyer, isSeller, isModerator, allow };
}

export async function listOrderMessages(req, res, next) {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const includeEvidenceParam = String(req.query?.include_evidence || req.query?.includeEvidence || "")
      .toLowerCase();
    const includeEvidence = ["1", "true", "yes", "on"].includes(includeEvidenceParam);
    const access = await resolveChatAccess(orderId, req.user);
    if (!access.order) return res.status(404).json({ message: 'Orden no encontrada' });
    if (!access.allow) return res.status(403).json({ message: 'No autorizado' });

    const r = await pool.query(
      `SELECT m.id, m.order_id, m.sender_id, m.body, m.image_url, m.is_system, m.created_at,
              COALESCE(u.nombre,u.username,u.email) AS sender_name,
              CASE WHEN d.moderator_id IS NOT NULL AND m.sender_id = d.moderator_id THEN TRUE ELSE FALSE END AS is_moderator
       FROM order_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       LEFT JOIN disputes d ON d.order_id = m.order_id
       WHERE m.order_id=$1
       ORDER BY m.created_at ASC
       LIMIT 500`,
      [orderId]
    );
    // Unread count (messages from the other party after last_read_at)
    let unread = 0;
    try {
      const { rows: rr } = await pool.query('SELECT last_read_at FROM order_reads WHERE order_id=$1 AND user_id=$2', [orderId, userId]);
      const last = rr[0]?.last_read_at;
      if (last) {
        const { rows: c } = await pool.query(
          'SELECT COUNT(1)::int AS c FROM order_messages WHERE order_id=$1 AND sender_id<>$2 AND created_at>=$3',
          [orderId, userId, last]
        );
        unread = c[0]?.c || 0;
      } else {
        const { rows: c } = await pool.query(
          'SELECT COUNT(1)::int AS c FROM order_messages WHERE order_id=$1 AND sender_id<>$2',
          [orderId, userId]
        );
        unread = c[0]?.c || 0;
      }
    } catch {}
    res.setHeader('X-Order-Unread', String(unread));

    let sellerEvidence = null;
    if (includeEvidence) {
      try {
        const { rows: orderRows } = await pool.query(
          `SELECT id, buyer_id, seller_id, delivery_payload, delivery_started_at, status, created_at, updated_at
           FROM orders
           WHERE id=$1`,
          [orderId]
        );
        const orderRow = orderRows[0] || null;
        const canSeeEvidence =
          orderRow && (access.isSeller || access.isBuyer || access.isModerator || isAdminUser(req.user));
        if (orderRow && canSeeEvidence) {
          const { rows: files } = await pool.query(
            `SELECT id, file_url, file_type, created_at
             FROM order_delivery_files
             WHERE order_id=$1
             ORDER BY created_at DESC
             LIMIT 50`,
            [orderId]
          );
          const payload = orderRow.delivery_payload || {};
          const evidenceText =
            typeof payload === "string"
              ? payload
              : payload?.note || payload?.text || payload?.message || null;
          const normalizedFiles = (files || []).map((f) => ({
            id: f.id,
            url: f.file_url,
            type: f.file_type,
            created_at: f.created_at,
          }));
          const hasEvidence = Boolean(
            (evidenceText && evidenceText.trim().length > 0) || normalizedFiles.length > 0
          );
          sellerEvidence = hasEvidence
            ? {
                text: evidenceText || null,
                payload: payload || null,
                images: normalizedFiles,
                created_at:
                  normalizedFiles[0]?.created_at ||
                  orderRow.delivery_started_at ||
                  orderRow.updated_at ||
                  orderRow.created_at ||
                  null,
              }
            : null;
        }
      } catch (err) {
        // Si hay problemas cargando evidencia, no bloqueamos el chat
        console.warn("No se pudo cargar evidencia de entrega para el chat", err);
      }
    }

    if (includeEvidence) {
      // Bloque de evidencia del vendedor para chat de disputa (admin/moderador)
      return res.json({ messages: r.rows, seller_evidence: sellerEvidence });
    }
    return res.json(r.rows);
  } catch (e) { next(e); }
}

export async function postOrderMessage(req, res, next) {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const { body } = req.body || {};
    const file = req.file || null;

    const access = await resolveChatAccess(orderId, req.user);
    if (!access.order) return res.status(404).json({ message: 'Orden no encontrada' });
    if (!access.allow) return res.status(403).json({ message: 'No autorizado' });

    const hasText = typeof body === 'string' && body.trim().length > 0;
    if (!hasText && !file) return res.status(400).json({ message: 'Mensaje vacío' });

    let imageUrl = null;
    if (file) {
      imageUrl = await buildChatImageUrl(req, file);
    }
    const { rows } = await pool.query(
      'INSERT INTO order_messages(order_id, sender_id, body, image_url, is_system) VALUES ($1,$2,$3,$4,FALSE) RETURNING id, order_id, sender_id, body, image_url, is_system, created_at',
      [orderId, userId, hasText ? body.trim() : null, imageUrl]
    );
    // Mark sender read now
    try {
      await pool.query(
        `INSERT INTO order_reads(order_id, user_id, last_read_at)
         VALUES ($1,$2, now())
         ON CONFLICT (order_id, user_id) DO UPDATE SET last_read_at=EXCLUDED.last_read_at`,
        [orderId, userId]
      );
    } catch {}
    // Notify the other party
    try {
      if (access.isBuyer || access.isSeller) {
        const recipient = access.isBuyer ? access.order.seller_id : access.order.buyer_id;
        await notify(recipient, 'ORDER_MESSAGE', { order_id: orderId, message_id: rows[0].id, has_image: !!file });
        notifyUsers([recipient], { type: 'ORDER_MESSAGE', order_id: orderId, message: rows[0] });
      } else {
        const recipients = [access.order.buyer_id, access.order.seller_id];
        await Promise.all(
          recipients.map((uid) =>
            notify(uid, 'ORDER_MESSAGE', { order_id: orderId, message_id: rows[0].id, has_image: !!file })
          )
        );
        notifyUsers(recipients, { type: 'ORDER_MESSAGE', order_id: orderId, message: rows[0] });
      }
    } catch {}
    return res.status(201).json(rows[0]);
  } catch (e) { next(e); }
}

export default { listOrderMessages, postOrderMessage, resolveChatAccess };
