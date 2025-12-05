import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { canTransition } from "../services/orderState.js";
import { finalizeIdempotency } from "../middleware/idempotency.js";
import { notify } from "../services/notifications.js";
import { notifyUsers } from "../services/ws.js";
import { calculateOrderPricing, withFeeBreakdown } from "../utils/pricing.js";
import {
  createWebpayTransaction,
  commitWebpayTransaction,
} from "../services/webpayPlus.js";
import { creditPlatform } from "../services/platformWalletService.js";

const FRONTEND_BASE_URL =
  process.env.FRONTEND_BASE_URL || "http://localhost:5173";
const BACKEND_BASE_URL = process.env.BACKEND_BASE_URL || null;

const redirectUrl = ({ status, orderId, amount, code } = {}) => {
  const url = new URL("/pago", FRONTEND_BASE_URL);
  if (status) url.searchParams.set("status", status);
  if (orderId) url.searchParams.set("order", orderId);
  if (Number.isFinite(amount)) url.searchParams.set("amount", String(amount));
  if (code !== undefined && code !== null) url.searchParams.set("code", String(code));
  return url.toString();
};

const backendBase = (req) =>
  BACKEND_BASE_URL || `${req.protocol}://${req.get("host")}`;

const buildBackendUrl = (pathname, req) => {
  try {
    return new URL(pathname, backendBase(req)).toString();
  } catch (e) {
    const base = (backendBase(req) || "").replace(/\/+$/, "");
    const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
    return `${base}${path}`;
  }
};

const buildBuyOrder = (orderId) =>
  `PG${orderId.replace(/-/g, "").slice(-24)}`.toUpperCase();

const safeNotify = async (userId, type, payload) => {
  if (!userId) return;
  try {
    await notify(userId, type, payload);
  } catch {}
};

async function persistPaymentStatus({
  token,
  paymentStatus,
  orderStatus,
  rawPayload,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const payment = await client.query(
      "SELECT order_id FROM payments WHERE provider_tx_id=$1 FOR UPDATE",
      [token]
    );
    if (payment.rowCount === 0) {
      const err = new Error("Pago no encontrado");
      err.status = 404;
      throw err;
    }
    const orderId = payment.rows[0].order_id;
    const order = await client.query(
      "SELECT * FROM orders WHERE id=$1 FOR UPDATE",
      [orderId]
    );
    if (order.rowCount === 0) {
      const err = new Error("Orden no existe");
      err.status = 404;
      throw err;
    }
    const currentOrder = order.rows[0];
    if (orderStatus && !canTransition(currentOrder.status, orderStatus)) {
      const err = new Error(
        `No se puede mover orden de ${currentOrder.status} a ${orderStatus}`
      );
      err.status = 409;
      throw err;
    }
    await client.query(
      "UPDATE payments SET status=$2, raw=$3::jsonb, updated_at=now() WHERE provider_tx_id=$1",
      [token, paymentStatus, JSON.stringify(rawPayload || {})]
    );
    if (orderStatus) {
      await client.query(
        "UPDATE orders SET status=$2, updated_at=now() WHERE id=$1",
        [orderId, orderStatus]
      );
    }
    const isSuccessfulPayment = paymentStatus === "COMMITTED" && orderStatus === "PAID_HELD";
    const wasPending = currentOrder.status !== "PAID_HELD";

    if (isSuccessfulPayment && wasPending) {
      const fee =
        withFeeBreakdown(currentOrder) ||
        calculateOrderPricing(
          currentOrder.unit_price_clp || currentOrder.listing_price_clp || 0,
          currentOrder.quantity || 1
        );
      const buyerTotal = Math.max(
        0,
        Math.round(fee?.buyer_total ?? fee?.total ?? currentOrder.buyer_total ?? 0)
      );
      if (buyerTotal > 0) {
        await creditPlatform({
          client,
          amount: buyerTotal,
          type: "PLATFORM_ORDER_CHARGE",
          reference: `order:${orderId}`,
          note: "Fondos retenidos por pago de orden",
        });
      }
    }

    await client.query("COMMIT");
    return {
      orderId,
      buyerId: currentOrder.buyer_id,
      sellerId: currentOrder.seller_id,
    };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

async function insertPaymentMessage(orderId, buyerId, sellerId) {
  const text =
    "Pago recibido correctamente. Los fondos estan seguros en escrow mientras el vendedor entrega tu pedido.";
  const { rows } = await pool.query(
    `INSERT INTO order_messages(order_id, sender_id, body, is_system)
     SELECT $1,$2,$3,TRUE
     WHERE NOT EXISTS (
       SELECT 1 FROM order_messages
       WHERE order_id=$1 AND sender_id=$2 AND body=$3
     )
     RETURNING id, order_id, sender_id, body, image_url, is_system, created_at`,
    [orderId, buyerId, text]
  );
  const message = rows[0] || null;
  if (message) {
    const recipients = [buyerId, sellerId].filter(Boolean);
    if (recipients.length) {
      try {
        notifyUsers(recipients, {
          type: "ORDER_MESSAGE",
          order_id: orderId,
          message,
        });
      } catch {}
    }
  }
}

/**
 * POST /payments/webpay/init
 * body: { order_id }
 * Acción: crea la transacción Webpay y devuelve url + token para el formulario.
 */
export async function webpayInit(req, res, next) {
  const buyerId = req.user.id;
  const { order_id } = req.body || {};
  try {
    if (!order_id) {
      const e = new Error("order_id requerido");
      e.status = 422;
      throw e;
    }
    const q = await pool.query("SELECT * FROM orders WHERE id=$1", [order_id]);
    if (q.rowCount === 0) {
      const e = new Error("Orden no existe");
      e.status = 404;
      throw e;
    }
    const o = q.rows[0];
    if (String(o.buyer_id) !== String(buyerId)) {
      const e = new Error("No autorizado");
      e.status = 403;
      throw e;
    }
    if (!canTransition(o.status, "PAYMENT_PENDING")) {
      const e = new Error(
        `No se puede iniciar pago en estado ${o.status}`
      );
      e.status = 409;
      throw e;
    }

    const fee =
      withFeeBreakdown(o) ||
      calculateOrderPricing(o.unit_price_clp || o.listing_price_clp || 0, o.quantity || 1);
    const buyerTotal = Math.max(0, Math.round(fee?.buyer_total ?? fee?.total ?? 0));

    await pool.query(
      `INSERT INTO payments(order_id, status, provider, amount_clp)
       VALUES ($1,'INIT','WEBPAY_PLUS',$2)
       ON CONFLICT (order_id) DO NOTHING`,
      [order_id, buyerTotal]
    );
    const needsAmountsUpdate =
      o.price_base == null ||
      o.buyer_fee == null ||
      o.buyer_fee_vat == null ||
      o.seller_fee == null ||
      o.seller_fee_vat == null ||
      o.payment_gateway_fee == null ||
      o.buyer_total == null ||
      o.seller_net_amount == null ||
      Number(o.buyer_total) !== buyerTotal;
    if (needsAmountsUpdate) {
      await pool.query(
        `UPDATE orders
         SET price_base=$2,
             buyer_fee=$3,
             buyer_fee_vat=$4,
             seller_fee=$5,
             seller_fee_vat=$6,
             payment_gateway_fee=$7,
             buyer_total=$8,
             seller_amount=$9,
             seller_net_amount=$9,
             commission_fee=$3,
             commission_vat=$4
         WHERE id=$1`,
        [
          order_id,
          fee?.price_base ?? null,
          fee?.buyer_fee ?? fee?.commission_fee ?? null,
          fee?.buyer_fee_vat ?? fee?.commission_vat ?? null,
          fee?.seller_fee ?? null,
          fee?.seller_fee_vat ?? null,
          fee?.payment_gateway_fee ?? null,
          buyerTotal,
          fee?.seller_net_amount ?? fee?.seller_amount ?? fee?.price_base ?? null,
        ]
      );
    }

    const buyOrder = buildBuyOrder(order_id);
    const sessionId = String(buyerId);
    const returnUrl = buildBackendUrl("/api/payments/webpay/callback", req);
    const tx = await createWebpayTransaction(
      buyOrder,
      sessionId,
      buyerTotal,
      returnUrl
    );

    await pool.query(
      "UPDATE payments SET provider_tx_id=$1, amount_clp=$2 WHERE order_id=$3",
      [tx.token, buyerTotal, order_id]
    );
    await pool.query(
      "UPDATE orders SET status='PAYMENT_PENDING', updated_at=now() WHERE id=$1",
      [order_id]
    );

    await logAudit(buyerId, "PAYMENT_INIT", "order", order_id, {
      token: `${tx.token.slice(0, 6)}***`,
    });

    const payload = { url: tx.url, token: tx.token, order_id };
    await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (e) {
    next(e);
  }
}

/**
 * POST /payments/webpay/commit
 * body: { token, success?: boolean }
 * Uso opcional para pruebas manuales en lugar del callback.
 */
export async function webpayCommit(req, res, next) {
  const userId = req.user.id;
  const { token, success = true } = req.body || {};
  try {
    if (!token) {
      const e = new Error("token requerido");
      e.status = 422;
      throw e;
    }
    let commit = null;
    if (success) {
      commit = await commitWebpayTransaction(token);
    }
    const wasSuccessful = success && commit?.response_code === 0;
    const paymentStatus = wasSuccessful ? "COMMITTED" : "FAILED";
    const orderStatus = wasSuccessful ? "PAID_HELD" : "CANCELLED";
    const result = await persistPaymentStatus({
      token,
      paymentStatus,
      orderStatus,
      rawPayload: commit || { manual: !success },
    });

    if (wasSuccessful) {
      await logAudit(userId, "PAYMENT_COMMIT", "order", result.orderId, {
        ok: true,
      });
      await safeNotify(result.buyerId, "PAYMENT_COMMIT", {
        order_id: result.orderId,
        status: "PAID_HELD",
      });
      await safeNotify(result.sellerId, "PAYMENT_COMMIT", {
        order_id: result.orderId,
        status: "PAID_HELD",
      });
      await insertPaymentMessage(result.orderId, result.buyerId, result.sellerId);
    } else {
      await logAudit(userId, "PAYMENT_FAIL", "order", result.orderId, {
        ok: false,
      });
      await safeNotify(result.buyerId, "PAYMENT_FAIL", {
        order_id: result.orderId,
        status: "CANCELLED",
      });
    }

    const payload = {
      ok: wasSuccessful,
      order_id: result.orderId,
      status: orderStatus,
    };
    await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (e) {
    next(e);
  }
}

/**
 * Endpoint de retorno llamado por Webpay (token_ws o TBK_TOKEN)
 */
export async function webpayCallback(req, res) {
  const token =
    req.body?.token_ws ||
    req.query?.token_ws ||
    req.query?.token ||
    null;
  const abortedToken =
    req.body?.TBK_TOKEN ||
    req.query?.TBK_TOKEN ||
    null;
  try {
    if (abortedToken) {
      const result = await persistPaymentStatus({
        token: abortedToken,
        paymentStatus: "FAILED",
        orderStatus: "CANCELLED",
        rawPayload: { reason: "aborted_by_user" },
      });
      await logAudit(
        result.buyerId,
        "PAYMENT_FAIL",
        "order",
        result.orderId,
        { ok: false, origin: "webpay" }
      );
      await safeNotify(result.buyerId, "PAYMENT_FAIL", {
        order_id: result.orderId,
        status: "CANCELLED",
      });
      return res.redirect(redirectUrl({ status: "aborted", orderId: result.orderId }));
    }
    if (!token) {
      return res.redirect(redirectUrl({ status: "error" }));
    }
    const commit = await commitWebpayTransaction(token);
    const success = commit?.response_code === 0;
    const result = await persistPaymentStatus({
      token,
      paymentStatus: success ? "COMMITTED" : "FAILED",
      orderStatus: success ? "PAID_HELD" : "CANCELLED",
      rawPayload: commit,
    });
    if (success) {
      await logAudit(
        result.buyerId,
        "PAYMENT_COMMIT",
        "order",
        result.orderId,
        { ok: true, origin: "webpay" }
      );
      await safeNotify(result.buyerId, "PAYMENT_COMMIT", {
        order_id: result.orderId,
        status: "PAID_HELD",
      });
      await safeNotify(result.sellerId, "PAYMENT_COMMIT", {
        order_id: result.orderId,
        status: "PAID_HELD",
      });
      try {
        await insertPaymentMessage(
          result.orderId,
          result.buyerId,
          result.sellerId
        );
      } catch {}
      return res.redirect(
        redirectUrl({
          status: "success",
          orderId: result.orderId,
          amount: Number(commit?.amount || commit?.amount_input || 0),
          code: commit?.authorization_code ?? commit?.response_code ?? undefined,
        })
      );
    }
    await logAudit(
      result.buyerId,
      "PAYMENT_FAIL",
      "order",
      result.orderId,
      { ok: false, origin: "webpay" }
    );
      await safeNotify(result.buyerId, "PAYMENT_FAIL", {
        order_id: result.orderId,
        status: "CANCELLED",
      });
    return res.redirect(
      redirectUrl({
        status: "failed",
        orderId: result.orderId,
        code: commit?.response_code ?? "error",
      })
    );
  } catch (e) {
    console.error("Webpay callback error", e);
    return res.redirect(redirectUrl({ status: "error" }));
  }
}

export default { webpayInit, webpayCommit, webpayCallback };
