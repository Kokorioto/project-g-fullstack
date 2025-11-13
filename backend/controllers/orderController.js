import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { canTransition } from "../services/orderState.js";
import { notify } from "../services/notifications.js";

/**
 * POST /orders
 * body: { product_id }
 * buyer = req.user.id  (asume middleware auth)
 */
export async function createOrder(req, res, next) {
  try {
    const buyerId = req.user.id;
    const { listing_id, product_id } = req.body || {};
    const id = listing_id || product_id;
    if (!id) { const e = new Error('listing_id es requerido'); e.status=422; throw e; }

    const p = await pool.query('SELECT id, seller_id, price_clp FROM listings WHERE id=$1', [id]);
    if (p.rowCount === 0) { const e = new Error('Publicación no existe'); e.status=404; throw e; }
    const { seller_id, price_clp } = p.rows[0];
    if (String(seller_id) === String(buyerId)) { const e = new Error('No puedes comprar tu propia publicación'); e.status=400; throw e; }

    const ins = await pool.query(
      `INSERT INTO orders(listing_id, buyer_id, seller_id, unit_price_clp, quantity, status)
       VALUES ($1,$2,$3,$4,1,'CREATED') RETURNING *`,
      [id, buyerId, seller_id, Number(price_clp)]
    );

    await logAudit(buyerId, 'ORDER_CREATE', 'order', ins.rows[0].id, { unit_price_clp: Number(price_clp) });
    try { await notify(seller_id, 'ORDER_CREATE', { order_id: ins.rows[0].id, listing_id: id, unit_price_clp: Number(price_clp) }); } catch {}
    return res.status(201).json(ins.rows[0]);
  } catch (err) { next(err); }
}

/**
 * POST /orders/:id/deliver
 * seller-only: attach delivery_payload {text|license|url}
 */
export async function deliverOrder(req, res, next) {
  const sellerId = req.user.id;
  const { id } = req.params;
  const { delivery_payload } = req.body || {};
  try {
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (String(o.seller_id) !== String(sellerId)) { const e = new Error('No autorizado'); e.status=403; throw e; }

    if (!canTransition(o.status, 'DELIVERED_BY_SELLER')) { const e = new Error(`No se puede entregar en estado ${o.status}`); e.status=409; throw e; }

    const upd = await pool.query(
      `UPDATE orders
       SET status='DELIVERED_BY_SELLER', updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id]
    );
    await logAudit(sellerId, 'ORDER_DELIVER', 'order', Number(id), { delivery_payload });
    // Notificar al comprador
    try { await notify(o.buyer_id, 'ORDER_DELIVER', { order_id: Number(id) }); } catch {}
    return res.json(upd.rows[0]);
  } catch (err) { next(err); }
}

/**
 * POST /orders/:id/confirm
 * buyer-only: confirm reception → RELEASE eligibility
 */
export async function confirmOrder(req, res, next) {
  const buyerId = req.user.id;
  const { id } = req.params;
  try {
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (String(o.buyer_id) !== String(buyerId)) { const e = new Error('No autorizado'); e.status=403; throw e; }

    if (!canTransition(o.status, 'CONFIRMED_BY_BUYER')) { const e = new Error(`No se puede confirmar en estado ${o.status}`); e.status=409; throw e; }

    const upd = await pool.query(
      `UPDATE orders
       SET status='CONFIRMED_BY_BUYER', updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id]
    );
    await logAudit(buyerId, 'ORDER_CONFIRM', 'order', Number(id), null);
    // Notificar al vendedor
    try { await notify(o.seller_id, 'ORDER_CONFIRM', { order_id: Number(id) }); } catch {}
    return res.json(upd.rows[0]);
  } catch (err) { next(err); }
}

/**
 * POST /orders/:id/dispute
 * buyer-only: abre disputa (adjunta reason + evidencia URL opcional)
 */
export async function openDispute(req, res, next) {
  const buyerId = req.user.id;
  const { id } = req.params;
  const { reason, evidence_url } = req.body || {};
  try {
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (String(o.buyer_id) !== String(buyerId)) { const e = new Error('No autorizado'); e.status=403; throw e; }

    if (!canTransition(o.status, 'DISPUTED')) { const e = new Error(`No se puede disputar en estado ${o.status}`); e.status=409; throw e; }

    const payload = { reason: reason || 'sin_detalle', evidence_url: evidence_url || null };
    const upd = await pool.query(
      `UPDATE orders SET status='DISPUTED', updated_at=now() WHERE id=$1 RETURNING *`,
      [id]
    );
    await logAudit(buyerId, 'ORDER_DISPUTE', 'order', Number(id), payload);
    // Notificar al vendedor
    try { await notify(o.seller_id, 'ORDER_DISPUTE', { order_id: Number(id), reason: payload.reason }); } catch {}
    return res.json(upd.rows[0]);
  } catch (err) { next(err); }
}

export async function listMyOrders(req, res, next) {
  try {
    const r = await pool.query('SELECT * FROM orders WHERE buyer_id=$1 ORDER BY id DESC LIMIT 100', [req.user.id]);
    res.json(r.rows);
  } catch (e) { next(e); }
}

export async function listMySales(req, res, next) {
  try {
    const r = await pool.query('SELECT * FROM orders WHERE seller_id=$1 ORDER BY id DESC LIMIT 100', [req.user.id]);
    res.json(r.rows);
  } catch (e) { next(e); }
}

export default {
  createOrder, deliverOrder, confirmOrder, openDispute,
  listMyOrders, listMySales
};

/*
# PRUEBAS MANUALES (ejemplo con httpie o curl)

# Crear orden (comprador)
# http POST :3001/api/orders Authorization:"Bearer <jwt>" product_id:=123

# Entregar (vendedor)
# http POST :3001/api/orders/1/deliver Authorization:"Bearer <jwt_vendedor>" delivery_payload:='{"license":"XXXX-YYYY"}'

# Confirmar (comprador)
# http POST :3001/api/orders/1/confirm Authorization:"Bearer <jwt>"

# Disputar (comprador)
# http POST :3001/api/orders/1/dispute Authorization:"Bearer <jwt>" reason="No funciona" evidence_url="https://..."
*/
