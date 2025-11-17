import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { canTransition } from "../services/orderState.js";
import { notify } from "../services/notifications.js";

const POSTGRES_RELATION_MISSING = "42P01";
const POSTGRES_COLUMN_MISSING = "42703";

const ORDER_SCHEMA = {
  LISTING_V2: "LISTING_V2",
  LEGACY_PRODUCT: "LEGACY_PRODUCT",
};

let cachedOrderSchemaMode = null;
let schemaProbePromise = null;

async function detectOrderSchema() {
  if (cachedOrderSchemaMode) return cachedOrderSchemaMode;
  if (schemaProbePromise) return schemaProbePromise;
  schemaProbePromise = pool
    .query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'orders'
          AND column_name IN ('listing_id', 'product_id')`
    )
    .then((res) => {
      const names = res.rows.map((r) => r.column_name);
      if (names.includes("listing_id")) {
        cachedOrderSchemaMode = ORDER_SCHEMA.LISTING_V2;
      } else if (names.includes("product_id")) {
        cachedOrderSchemaMode = ORDER_SCHEMA.LEGACY_PRODUCT;
      } else {
        cachedOrderSchemaMode = ORDER_SCHEMA.LISTING_V2;
      }
      return cachedOrderSchemaMode;
    })
    .catch((err) => {
      console.warn("No se pudo detectar esquema de orders:", err?.message || err);
      cachedOrderSchemaMode = ORDER_SCHEMA.LISTING_V2;
      return cachedOrderSchemaMode;
    })
    .finally(() => {
      schemaProbePromise = null;
    });
  return schemaProbePromise;
}

async function resolveLegacyProductId(listingId) {
  const queries = [
    { sql: "SELECT id FROM products WHERE listing_id::text = $1 LIMIT 1", params: [listingId] },
    { sql: "SELECT id FROM products WHERE id::text = $1 LIMIT 1", params: [listingId] },
  ];
  for (const { sql, params } of queries) {
    try {
      const res = await pool.query(sql, params);
      if (res.rowCount > 0) return res.rows[0].id;
    } catch (err) {
      if (err?.code === POSTGRES_RELATION_MISSING) {
        console.warn("Tabla products no existe en este esquema, no se puede mapear listing->product");
        return null;
      }
      if (err?.code === POSTGRES_COLUMN_MISSING) {
        continue;
      }
      throw err;
    }
  }
  return null;
}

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

    const schemaMode = await detectOrderSchema();
    let orderRow;
    if (schemaMode === ORDER_SCHEMA.LEGACY_PRODUCT) {
      const legacyProductId = await resolveLegacyProductId(id);
      if (!legacyProductId) {
        const err = new Error("No se pudo asociar la publicación con un producto legacy");
        err.status = 409;
        throw err;
      }
      const amount = Math.round(Number(price_clp || 0));
      if (!Number.isFinite(amount) || amount <= 0) {
        const err = new Error("Precio inválido para la orden");
        err.status = 409;
        throw err;
      }
      const legacyInsert = await pool.query(
        `INSERT INTO orders(product_id, buyer_id, seller_id, amount_clp, status)
         VALUES ($1,$2,$3,$4,'CREATED') RETURNING *`,
        [legacyProductId, buyerId, seller_id, amount]
      );
      orderRow = legacyInsert.rows[0];
    } else {
      const ins = await pool.query(
        `INSERT INTO orders(listing_id, buyer_id, seller_id, unit_price_clp, quantity, status)
         VALUES ($1,$2,$3,$4,1,'CREATED') RETURNING *`,
        [id, buyerId, seller_id, Number(price_clp)]
      );
      orderRow = ins.rows[0];
    }

    await logAudit(buyerId, 'ORDER_CREATE', 'order', orderRow.id, { unit_price_clp: Number(price_clp) });
    try { await notify(seller_id, 'ORDER_CREATE', { order_id: orderRow.id, listing_id: id, unit_price_clp: Number(price_clp) }); } catch {}
    return res.status(201).json(orderRow);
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
