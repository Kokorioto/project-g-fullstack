import path from 'path';
import { pool } from '../config/db.js';
import { notify } from '../services/notifications.js';
import { notifyUsers } from '../services/ws.js';

// Utility to build public URL for uploaded file
function buildPublicUrl(filePath) {
  // filePath is absolute path inside uploads dir
  const idx = filePath.lastIndexOf(path.sep + 'uploads' + path.sep);
  const rel = idx >= 0 ? filePath.substring(idx + 1 + 'uploads'.length) : path.basename(filePath);
  // Serve under /uploads
  return '/uploads' + rel.replace(/\\/g, '/');
}

export async function listOrderMessages(req, res, next) {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    // Ensure user is participant of the order
    const oq = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [orderId]);
    if (oq.rowCount === 0) return res.status(404).json({ message: 'Orden no encontrada' });
    const o = oq.rows[0];
    if (String(o.buyer_id) !== String(userId) && String(o.seller_id) !== String(userId)) {
      return res.status(403).json({ message: 'No autorizado' });
    }

    const r = await pool.query(
      `SELECT m.id, m.order_id, m.sender_id, m.body, m.image_url, m.created_at,
              COALESCE(u.nombre,u.username,u.email) AS sender_name
       FROM order_messages m
       LEFT JOIN users u ON u.id = m.sender_id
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
    return res.json(r.rows);
  } catch (e) { next(e); }
}

export async function postOrderMessage(req, res, next) {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const { body } = req.body || {};
    const file = req.file || null;

    const oq = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [orderId]);
    if (oq.rowCount === 0) return res.status(404).json({ message: 'Orden no encontrada' });
    const o = oq.rows[0];
    if (String(o.buyer_id) !== String(userId) && String(o.seller_id) !== String(userId)) {
      return res.status(403).json({ message: 'No autorizado' });
    }

    const hasText = typeof body === 'string' && body.trim().length > 0;
    if (!hasText && !file) return res.status(400).json({ message: 'Mensaje vacío' });

    let imageUrl = null;
    if (file) {
      const rel = buildPublicUrl(file.path);
      const base = process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
      imageUrl = new URL(rel, base).toString();
    }
    const { rows } = await pool.query(
      'INSERT INTO order_messages(order_id, sender_id, body, image_url) VALUES ($1,$2,$3,$4) RETURNING id, order_id, sender_id, body, image_url, created_at',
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
      const recipient = String(o.buyer_id) === String(userId) ? o.seller_id : o.buyer_id;
      await notify(recipient, 'ORDER_MESSAGE', { order_id: orderId, message_id: rows[0].id, has_image: !!file });
      notifyUsers([recipient], { type: 'ORDER_MESSAGE', order_id: orderId, message: rows[0] });
    } catch {}
    return res.status(201).json(rows[0]);
  } catch (e) { next(e); }
}

export default { listOrderMessages, postOrderMessage };
