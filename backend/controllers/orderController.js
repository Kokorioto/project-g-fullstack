import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { canTransition } from "../services/orderState.js";
import { notify } from "../services/notifications.js";
import { notifyUsers } from "../services/ws.js";
import { toPublicUrl } from "../utils/uploads.js";
import { createDispute } from "./disputeController.js";
import { insertSystemMessage } from "../services/orderMessages.js";

const AUTO_CONFIRM_DEFAULT_HOURS = Number(process.env.ORDER_AUTO_CONFIRM_HOURS || 24);
const MIN_DELIVERY_HOURS = 1;
const MAX_DELIVERY_HOURS = 240;

const normalizeHours = (value, fallback = AUTO_CONFIRM_DEFAULT_HOURS) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return Math.min(Math.max(fallback, MIN_DELIVERY_HOURS), MAX_DELIVERY_HOURS);
  return Math.min(Math.max(parsed, MIN_DELIVERY_HOURS), MAX_DELIVERY_HOURS);
};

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
  const buyerId = req.user.id;
  const { listing_id, product_id, quantity } = req.body || {};
  const id = listing_id || product_id;
  if (!id) {
    const e = new Error("listing_id es requerido");
    e.status = 422;
    throw e;
  }
  const requestedQty = Number(quantity ?? 1);
  if (!Number.isInteger(requestedQty) || requestedQty <= 0) {
    const e = new Error("quantity debe ser un entero positivo");
    e.status = 422;
    throw e;
  }
  const client = await pool.connect();
  try {
<<<<<<< HEAD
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
=======
    await client.query("BEGIN");
    const listing = await client.query(
      "SELECT id, seller_id, price_clp, stock FROM listings WHERE id=$1 FOR UPDATE",
      [id]
    );
    if (listing.rowCount === 0) {
      throw Object.assign(new Error("Publicación no existe"), { status: 404 });
    }
    const { seller_id, price_clp, stock } = listing.rows[0];
    if (String(seller_id) === String(buyerId)) {
      throw Object.assign(new Error("No puedes comprar tu propia publicación"), { status: 400 });
    }
    if (stock != null && Number(stock) >= 0 && requestedQty > Number(stock)) {
      throw Object.assign(new Error("No hay stock suficiente"), { status: 409 });
    }
    const { rows } = await client.query(
      `INSERT INTO orders(listing_id, buyer_id, seller_id, unit_price_clp, quantity, status)
       VALUES ($1,$2,$3,$4,$5,'CREATED') RETURNING *`,
      [id, buyerId, seller_id, Number(price_clp), requestedQty]
    );
    if (stock != null && Number(stock) >= 0) {
      await client.query("UPDATE listings SET stock = stock - $2 WHERE id=$1", [id, requestedQty]);
    }
    await client.query("COMMIT");
    await logAudit(buyerId, 'ORDER_CREATE', 'order', rows[0].id, { unit_price_clp: Number(price_clp), quantity: requestedQty });
    try {
      await notify(seller_id, 'ORDER_CREATE', { order_id: rows[0].id, listing_id: id, unit_price_clp: Number(price_clp), quantity: requestedQty });
    } catch {}
    return res.status(201).json(rows[0]);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

export async function startDelivery(req, res, next) {
  const sellerId = req.user.id;
  const { id } = req.params;
  const { estimateHours } = req.body || {};
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const q = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [id]);
    if (q.rowCount === 0) {
      throw Object.assign(new Error("Orden no existe"), { status: 404 });
    }
    const o = q.rows[0];
    if (String(o.seller_id) !== String(sellerId)) {
      throw Object.assign(new Error("No autorizado"), { status: 403 });
    }
    if (o.status !== "PAID_HELD") {
      throw Object.assign(new Error("Solo puedes iniciar la entrega cuando el pago está retenido"), {
        status: 409,
      });
    }
    const normalizedHours = normalizeHours(estimateHours, o.delivery_time_hours || AUTO_CONFIRM_DEFAULT_HOURS);
    const autoConfirmAt = new Date(Date.now() + normalizedHours * 60 * 60 * 1000);

    await client.query(
      `UPDATE orders
       SET status='DELIVERY_IN_PROGRESS',
           delivery_started_at=now(),
           delivery_estimate_hours=$2,
           auto_confirm_at=$3,
           updated_at=now()
       WHERE id=$1`,
      [id, normalizedHours, autoConfirmAt]
    );

    const systemMessage = await insertSystemMessage(client, id, sellerId, "El vendedor inició la entrega.");
    await logAudit(sellerId, "ORDER_START_DELIVERY", "order", id, { estimate_hours: normalizedHours });
    await client.query("COMMIT");

    try {
      await notify(o.buyer_id, "ORDER_START_DELIVERY", { order_id: id, estimate_hours: normalizedHours });
      notifyUsers([o.buyer_id, o.seller_id], { type: "ORDER_MESSAGE", order_id: id, message: systemMessage });
    } catch {}

    return res.json({ ok: true, auto_confirm_at: autoConfirmAt.toISOString(), estimate_hours: normalizedHours });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
>>>>>>> Damian
}

export async function deliverOrder(req, res, next) {
  const sellerId = req.user.id;
  const { id } = req.params;
  const files = Array.isArray(req.files) ? req.files : [];
  const { delivery_payload, delivery_note } = req.body || {};
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const q = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [id]);
    if (q.rowCount === 0) {
      throw Object.assign(new Error("Orden no existe"), { status: 404 });
    }
    const o = q.rows[0];
    if (String(o.seller_id) !== String(sellerId)) {
      throw Object.assign(new Error("No autorizado"), { status: 403 });
    }
    if (!["PAID_HELD", "DELIVERY_IN_PROGRESS"].includes(o.status)) {
      throw Object.assign(new Error("No se puede entregar en el estado actual"), { status: 409 });
    }

    let payload = null;
    if (delivery_payload) {
      if (typeof delivery_payload === "string") {
        try {
          payload = JSON.parse(delivery_payload);
        } catch {
          payload = { note: delivery_payload };
        }
      } else if (typeof delivery_payload === "object") {
        payload = delivery_payload;
      }
    }
    const note = typeof delivery_note === "string" && delivery_note.trim().length > 0 ? delivery_note.trim() : null;
    if (!payload && note) {
      payload = { note };
    }

    const filesSaved = [];
    for (const file of files) {
      const fileUrl = toPublicUrl(req, file.path);
      const { rows } = await client.query(
        `INSERT INTO order_delivery_files(order_id, uploader_id, file_url, file_type)
         VALUES ($1,$2,$3,$4)
         RETURNING id, file_url, file_type, created_at`,
        [id, sellerId, fileUrl, file.mimetype || null]
      );
      filesSaved.push(rows[0]);
    }

    const hasEvidence = filesSaved.length > 0;
    const upd = await client.query(
      `UPDATE orders
       SET status='DELIVERED_BY_SELLER',
           delivery_payload=$2,
           has_evidence = has_evidence OR $3,
           updated_at=now()
       WHERE id=$1
       RETURNING *`,
      [id, payload || null, hasEvidence]
    );

    await logAudit(sellerId, "ORDER_DELIVER", "order", id, {
      note: payload?.note || null,
      files: filesSaved.length,
    });
    const deliveryMessage =
      filesSaved.length > 0 ? "El vendedor marcó la entrega y adjuntó nuevas pruebas." : "El vendedor marcó la entrega.";
    const systemMessage = await insertSystemMessage(client, id, sellerId, deliveryMessage);

    await client.query("COMMIT");

    try {
      await notify(o.buyer_id, "ORDER_DELIVER", { order_id: id, files: filesSaved.length });
      notifyUsers([o.buyer_id, o.seller_id], { type: "ORDER_MESSAGE", order_id: id, message: systemMessage });
    } catch {}

    return res.json({ ...upd.rows[0], delivery_files: filesSaved });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

export async function confirmOrder(req, res, next) {
  const buyerId = req.user.id;
  const { id } = req.params;
  try {
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (String(o.buyer_id) !== String(buyerId)) { const e = new Error('No autorizado'); e.status=403; throw e; }

    if (!canTransition(o.status, 'CONFIRMED_BY_BUYER')) { const e = new Error(`No se puede confirmar en estado ${o.status}`); e.status=409; throw e; }

    const confirmWithoutEvidence = !o.has_evidence;

    const upd = await pool.query(
      `UPDATE orders
       SET status='CONFIRMED_BY_BUYER',
           confirmation_without_evidence = confirmation_without_evidence OR $2,
           updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id, confirmWithoutEvidence]
    );
    await logAudit(buyerId, 'ORDER_CONFIRM', 'order', Number(id), null);
    const systemMessage = await insertSystemMessage(pool, id, buyerId, "El comprador confirmÃ³ la entrega.");
    // Notificar al vendedor
    try {
      await notify(o.seller_id, 'ORDER_CONFIRM', { order_id: Number(id) });
      notifyUsers([o.buyer_id, o.seller_id], { type: "ORDER_MESSAGE", order_id: id, message: systemMessage });
    } catch {}
    return res.json(upd.rows[0]);
  } catch (err) { next(err); }
}

export async function releaseOrderFunds(req, res, next) {
  const adminId = req.user.id;
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const order = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [id]);
    if (order.rowCount === 0) {
      throw Object.assign(new Error("Orden no existe"), { status: 404 });
    }
    const o = order.rows[0];
    if (o.status !== "CONFIRMED_BY_BUYER") {
      throw Object.assign(new Error("Solo puedes liberar pagos confirmados por el comprador"), {
        status: 409,
      });
    }
    const updated = await client.query(
      `UPDATE orders
       SET status='RELEASED',
           released_at=now(),
           released_by=$2,
           updated_at=now()
       WHERE id=$1
       RETURNING *`,
      [id, adminId]
    );
    const systemMessage = await insertSystemMessage(
      client,
      id,
      adminId,
      "Un moderador liberó el pago al vendedor."
    );
    await client.query("COMMIT");
    await logAudit(adminId, "ORDER_RELEASE", "order", id, null);
    try {
      await notify(o.seller_id, "ORDER_RELEASED", { order_id: id });
      notifyUsers([o.buyer_id, o.seller_id], {
        type: "ORDER_MESSAGE",
        order_id: id,
        message: systemMessage,
      });
    } catch {}
    return res.json(updated.rows[0]);
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * POST /orders/:id/dispute
 * buyer-only: abre disputa (adjunta reason + evidencia URL opcional)
 */
export async function openDispute(req, res, next) {
  req.body = {
    ...(req.body || {}),
    order_id: req.params.id,
  };
  return createDispute(req, res, next);
}

export async function getOrderDetail(req, res, next) {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const isSupportUser = Boolean(req.user?.isSuperadmin) || req.user?.role === 'admin' || req.user?.role === 'moderator';
    const order = await pool.query(
      `SELECT o.*,
              COALESCE(l.title, 'PublicaciÃ³n eliminada') AS listing_title,
              l.description  AS listing_description,
              COALESCE(l.thumbnail_url, l.image_url, '') AS listing_image_url,
              l.price_clp    AS listing_price_clp,
              l.category     AS listing_category,
              COALESCE(s.nombre, s.username, s.email) AS seller_name,
              COALESCE(b.nombre, b.username, b.email) AS buyer_name
       FROM orders o
       LEFT JOIN listings l ON l.id = o.listing_id
       LEFT JOIN users s ON s.id = o.seller_id
       LEFT JOIN users b ON b.id = o.buyer_id
       WHERE o.id=$1`,
      [id]
    );
    if (order.rowCount === 0) {
      return res.status(404).json({ message: "Orden no existe" });
    }
    const o = order.rows[0];
    const isBuyer = String(o.buyer_id) === String(userId);
    const isSeller = String(o.seller_id) === String(userId);
    const dispute = await pool.query(
      `SELECT d.*,
              COALESCE(m.nombre, m.username, m.email) AS moderator_name
       FROM disputes d
       LEFT JOIN users m ON m.id = d.moderator_id
       WHERE d.order_id=$1
       ORDER BY d.created_at DESC
       LIMIT 1`,
      [id]
    );
    const disputeRow = dispute.rows[0] || null;
    const isModerator =
      disputeRow &&
      disputeRow.moderator_id &&
      String(disputeRow.moderator_id) === String(userId);
    if (!isBuyer && !isSeller && !isModerator && !isSupportUser) {
      return res.status(403).json({ message: "No autorizado" });
    }
    const deliveryFiles = await pool.query(
      `SELECT id, file_url, file_type, created_at
       FROM order_delivery_files
       WHERE order_id=$1
       ORDER BY created_at ASC`,
      [id]
    );
    const { rows: ratingRows } = await pool.query(
      `SELECT r.order_id, r.rater_id, r.ratee_id, r.score, r.comment, r.created_at,
              COALESCE(u.nombre, u.username, u.email) AS rater_name
       FROM ratings r
       LEFT JOIN users u ON u.id = r.rater_id
       WHERE r.order_id=$1`,
      [id]
    );
    const mapRating = (row) => ({
      order_id: row.order_id,
      rater_id: row.rater_id,
      ratee_id: row.ratee_id,
      score: Number(row.score),
      comment: row.comment,
      created_at: row.created_at,
      rater_name: row.rater_name,
    });
    const buyerRatingRow = ratingRows.find((r) => String(r.rater_id) === String(o.buyer_id));
    const sellerRatingRow = ratingRows.find((r) => String(r.rater_id) === String(o.seller_id));
    const viewerRatingRow = ratingRows.find((r) => String(r.rater_id) === String(userId));
    const allowedRatingStatuses = new Set(["CONFIRMED_BY_BUYER", "RELEASED", "REFUNDED", "CANCELLED"]);
    const viewerIsParty = String(o.buyer_id) === String(userId) || String(o.seller_id) === String(userId);
    const viewerCanRate = viewerIsParty && allowedRatingStatuses.has(o.status) && !viewerRatingRow;
    const canViewEvidence = isSeller || isModerator || isSupportUser;
    const listingInfo = {
      id: o.listing_id,
      title: o.listing_title,
      description: o.listing_description,
      image_url: o.listing_image_url,
      price_clp: o.listing_price_clp,
      category: o.listing_category,
    };
    return res.json({
      ...o,
      delivery_payload: canViewEvidence ? o.delivery_payload : null,
      delivery_files_count: deliveryFiles.rowCount,
      can_view_delivery_files: canViewEvidence,
      listing: listingInfo,
      delivery_files: canViewEvidence ? deliveryFiles.rows : [],
      dispute: disputeRow,
      viewer_role: isBuyer ? "buyer" : isSeller ? "seller" : (isModerator || isSupportUser) ? "moderator" : "guest",
      buyer_rating: buyerRatingRow ? mapRating(buyerRatingRow) : null,
      seller_rating: sellerRatingRow ? mapRating(sellerRatingRow) : null,
      viewer_rating: viewerRatingRow ? mapRating(viewerRatingRow) : null,
      viewer_can_rate: viewerCanRate,
    });
  } catch (e) {
    next(e);
  }
}

export async function listMyOrders(req, res, next) {
  try {
    const r = await pool.query(
      `SELECT o.*,
              COALESCE(l.title, 'PublicaciÃ³n eliminada') AS listing_title,
              COALESCE(l.thumbnail_url, l.image_url, '') AS listing_image_url,
              l.price_clp AS listing_price_clp,
              l.category AS listing_category
       FROM orders o
       LEFT JOIN listings l ON l.id = o.listing_id
       WHERE o.buyer_id=$1
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json(r.rows);
  } catch (e) { next(e); }
}

export async function listMySales(req, res, next) {
  try {
    const r = await pool.query(
      `SELECT o.*,
              COALESCE(l.title, 'PublicaciÃ³n eliminada') AS listing_title,
              COALESCE(l.thumbnail_url, l.image_url, '') AS listing_image_url,
              l.price_clp AS listing_price_clp,
              l.category AS listing_category
       FROM orders o
       LEFT JOIN listings l ON l.id = o.listing_id
       WHERE o.seller_id=$1
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json(r.rows);
  } catch (e) { next(e); }
}

export async function rateOrder(req, res, next) {
  const userId = req.user.id;
  const { id } = req.params;
  const { score, comment } = req.body || {};
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore) || numericScore < 1 || numericScore > 5) {
    return res.status(422).json({ message: "La calificaciÃ³n debe estar entre 1 y 5" });
  }
  const sanitizedComment =
    comment && String(comment).trim().length > 0
      ? String(comment).trim().slice(0, 500)
      : null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const order = await client.query(
      "SELECT buyer_id, seller_id, status FROM orders WHERE id=$1 FOR UPDATE",
      [id]
    );
    if (order.rowCount === 0) {
      throw Object.assign(new Error("Orden no existe"), { status: 404 });
    }
    const o = order.rows[0];
    const isBuyer = String(o.buyer_id) === String(userId);
    const isSeller = String(o.seller_id) === String(userId);
    if (!isBuyer && !isSeller) {
      throw Object.assign(new Error("No autorizado"), { status: 403 });
    }
    const allowedStatuses = new Set(["CONFIRMED_BY_BUYER", "RELEASED", "REFUNDED", "CANCELLED"]);
    if (!allowedStatuses.has(o.status)) {
      throw Object.assign(
        new Error("Solo puedes calificar una orden completada"),
        { status: 409 }
      );
    }
    const existing = await client.query(
      "SELECT id FROM ratings WHERE order_id=$1 AND rater_id=$2",
      [id, userId]
    );
    if (existing.rowCount > 0) {
      throw Object.assign(new Error("Ya enviaste una calificaciÃ³n para esta orden"), {
        status: 409,
      });
    }
    const rateeId = isBuyer ? o.seller_id : o.buyer_id;
    const inserted = await client.query(
      `INSERT INTO ratings(order_id, rater_id, ratee_id, score, comment)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING order_id, rater_id, ratee_id, score, comment, created_at`,
      [id, userId, rateeId, numericScore, sanitizedComment]
    );
    await client.query("COMMIT");
    return res.status(201).json(inserted.rows[0]);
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
  createOrder,
  startDelivery,
  deliverOrder,
  confirmOrder,
  releaseOrderFunds,
  openDispute,
  getOrderDetail,
  listMyOrders,
  listMySales,
  rateOrder,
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



