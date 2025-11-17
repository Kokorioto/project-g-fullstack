import crypto from "node:crypto";
import webpayTransaction, {
  buildReturnUrl,
  resolveBackendBaseUrl,
  resolveFrontendBaseUrl,
} from "../services/webpay.js";
import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { canTransition } from "../services/orderState.js";
import { finalizeIdempotency } from "../middleware/idempotency.js";
import { notify } from "../services/notifications.js";

const frontendBaseUrl = resolveFrontendBaseUrl();
const backendBaseUrl = resolveBackendBaseUrl();

const ensureLength = (value, max, fallback) => {
  if (!value) return fallback.slice(0, max);
  const clean = String(value).trim();
  if (!clean) return fallback.slice(0, max);
  return clean.length > max ? clean.slice(0, max) : clean;
};

const sanitizeBuyOrder = (orderId, provided) => {
  const base =
    provided ||
    `PG${orderId}-${Date.now()}-${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
  const filtered = base.replace(/[^A-Za-z0-9_-]/g, "");
  const fallback = `PG${Date.now()}`.slice(-26);
  return ensureLength(filtered || fallback, 26, fallback);
};

const sanitizeSessionId = (orderId, userId, provided) => {
  const base =
    provided ||
    `${userId || "anon"}-${orderId}-${Date.now()}-${Math.floor(
      Math.random() * 1000
    )}`;
  const filtered = base.replace(/[^A-Za-z0-9_-]/g, "");
  const fallback = `S${Date.now()}`;
  return ensureLength(filtered || fallback, 61, fallback);
};

const computeOrderAmount = (orderRow) => {
  if (!orderRow) return 0;
  if (orderRow.total_clp != null) return Number(orderRow.total_clp);
  if (orderRow.amount_clp != null) return Number(orderRow.amount_clp);
  const unit = Number(orderRow.unit_price_clp || 0);
  const qty = Number(orderRow.quantity || 1);
  return Math.round(unit * qty);
};

const buildResultUrl = (status, orderId, extra = {}) => {
  try {
    const base = `${frontendBaseUrl}/`;
    const url = new URL("/payment-result", base);
    if (status) url.searchParams.set("status", status);
    if (orderId) url.searchParams.set("order", orderId);
    Object.entries(extra).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      url.searchParams.set(key, String(value));
    });
    return url.toString();
  } catch {
    return `${frontendBaseUrl}/payment-result?status=${encodeURIComponent(
      status || "error"
    )}`;
  }
};

const redirectToResult = (res, status, orderId, extra = {}) =>
  res.redirect(buildResultUrl(status, orderId, extra));

const extractTokenFields = (req = {}) => {
  const body = req.body || {};
  const query = req.query || {};
  const tokenWs =
    body.token_ws ||
    body.token ||
    query.token_ws ||
    query.token ||
    null;
  const tbkToken = body.TBK_TOKEN || query.TBK_TOKEN || null;
  return {
    token_ws: tokenWs,
    TBK_TOKEN: tbkToken,
  };
};

const fetchOrderById = async (orderId) => {
  const order = await pool.query("SELECT * FROM orders WHERE id = $1", [
    orderId,
  ]);
  return order.rowCount ? order.rows[0] : null;
};

const updatePaymentStatus = async (
  orderId,
  status,
  patch = {},
  rawPayload = null
) => {
  const columns = [];
  const values = [];
  let idx = 3;
  Object.entries(patch).forEach(([key, value]) => {
    columns.push(`${key} = $${idx}`);
    values.push(value);
    idx += 1;
  });
  if (rawPayload) {
    columns.push(`raw = $${idx}`);
    values.push(JSON.stringify(rawPayload));
    idx += 1;
  }
  const sql = `
    UPDATE payments
       SET status = $1,
           updated_at = now()
           ${columns.length ? `, ${columns.join(", ")}` : ""}
     WHERE order_id = $2
  `;
  await pool.query(sql, [status, orderId, ...values]);
};

const commitOrderStatus = async (order, nextStatus) => {
  if (!order) return null;
  if (order.status === nextStatus) return order;
  if (!canTransition(order.status, nextStatus)) return order;
  const result = await pool.query(
    "UPDATE orders SET status=$1, updated_at=now() WHERE id=$2 RETURNING *",
    [nextStatus, order.id]
  );
  return result.rowCount ? result.rows[0] : order;
};

/**
 * POST /api/payments/webpay/create
 * Crea una transacción en Webpay Plus y retorna token/url
 */
export async function createTransaction(req, res, next) {
  const buyerId = req.user?.id;
  const { order_id, buyOrder, sessionId, amount } = req.body || {};
  try {
    if (!order_id) {
      const err = new Error("order_id es requerido");
      err.status = 422;
      throw err;
    }

    const order = await fetchOrderById(order_id);
    if (!order) {
      const err = new Error("Orden no existe");
      err.status = 404;
      throw err;
    }

    if (String(order.buyer_id) !== String(buyerId)) {
      const err = new Error("No autorizado para iniciar el pago");
      err.status = 403;
      throw err;
    }

    if (!canTransition(order.status, "PAYMENT_PENDING")) {
      const err = new Error(
        `No se puede iniciar pago desde estado ${order.status}`
      );
      err.status = 409;
      throw err;
    }

    const computedAmount = computeOrderAmount(order);
    const amountInt =
      amount != null && Number(amount) > 0
        ? Math.round(Number(amount))
        : computedAmount;

    const sanitizedBuyOrder = sanitizeBuyOrder(order_id, buyOrder);
    const sanitizedSession = sanitizeSessionId(order_id, buyerId, sessionId);
    const returnUrl = buildReturnUrl();

    const tx = webpayTransaction;
    let response;
    try {
      response = await tx.create(
        sanitizedBuyOrder,
        sanitizedSession,
        amountInt,
        returnUrl
      );
    } catch (sdkErr) {
      console.error("webpay_create_error", sdkErr?.message || sdkErr);
      const err = new Error("No se pudo inicializar la transacción Webpay");
      err.status = 502;
      throw err;
    }

    await pool.query(
      `INSERT INTO payments(order_id, provider, status, amount_clp, provider_tx_id, buy_order, session_id, raw, updated_at)
       VALUES ($1,'WEBPAY_PLUS','INIT',$2,$3,$4,$5,$6,now())
       ON CONFLICT (order_id) DO UPDATE SET
          provider='WEBPAY_PLUS',
          status='INIT',
          amount_clp=EXCLUDED.amount_clp,
          provider_tx_id=EXCLUDED.provider_tx_id,
          buy_order=EXCLUDED.buy_order,
          session_id=EXCLUDED.session_id,
          raw=EXCLUDED.raw,
          updated_at=now()`,
      [
        order_id,
        amountInt,
        response.token,
        sanitizedBuyOrder,
        sanitizedSession,
        JSON.stringify({
          event: "create",
          token: response.token,
          url: response.url,
          backendBaseUrl,
        }),
      ]
    );

    await commitOrderStatus(order, "PAYMENT_PENDING");

    await logAudit(buyerId, "PAYMENT_INIT", "order", order_id, {
      buyOrder: sanitizedBuyOrder,
      amount: amountInt,
    });

    const payload = {
      url: response.url,
      token: response.token,
      order_id,
      buyOrder: sanitizedBuyOrder,
    };
    await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/payments/webpay/commit
 * Endpoint de retorno de Webpay (token_ws o TBK_TOKEN)
 */
export async function commitTransaction(req, res, next) {
  const { token_ws, TBK_TOKEN } = extractTokenFields(req);
  const token = token_ws || TBK_TOKEN;
  if (!token) {
    return redirectToResult(res, "error", "", { message: "missing_token" });
  }

  try {
    const paymentQuery = await pool.query(
      "SELECT * FROM payments WHERE provider_tx_id=$1 OR buy_order=$1 LIMIT 1",
      [token]
    );
    if (paymentQuery.rowCount === 0) {
      return redirectToResult(res, "error", "", { message: "payment_not_found" });
    }
    const payment = paymentQuery.rows[0];
    const order = await fetchOrderById(payment.order_id);

    if (TBK_TOKEN && !token_ws) {
      await updatePaymentStatus(payment.order_id, "ABORTED", {
        provider_tx_id: TBK_TOKEN,
      });
      if (order) {
        await commitOrderStatus(order, "CANCELLED");
        await logAudit(order.buyer_id, "PAYMENT_ABORT", "order", order.id, {
          token: TBK_TOKEN.slice(0, 6),
        });
      }
      return redirectToResult(res, "aborted", payment.order_id, {
        token: TBK_TOKEN,
      });
    }

    const tx = webpayTransaction;
    const commitResponse = await tx.commit(token_ws);
    const approved =
      commitResponse.status === "AUTHORIZED" &&
      Number(commitResponse.response_code) === 0;

    await updatePaymentStatus(
      payment.order_id,
      approved ? "AUTHORIZED" : "FAILED",
      {
        provider_tx_id: token_ws,
        response_code:
          commitResponse.response_code != null
            ? Number(commitResponse.response_code)
            : null,
        authorization_code: commitResponse.authorization_code,
        payment_type_code: commitResponse.payment_type_code,
        installments_number:
          commitResponse.installments_number != null
            ? Number(commitResponse.installments_number)
            : null,
        amount_clp:
          payment.amount_clp ||
          (commitResponse.amount != null
            ? Math.round(Number(commitResponse.amount))
            : null) ||
          computeOrderAmount(order),
      },
      {
        event: "commit",
        response: commitResponse,
      }
    );

    if (order) {
      if (approved) {
        await commitOrderStatus(order, "PAID_HELD");
        try {
          await notify(order.buyer_id, "PAYMENT_COMMIT", {
            order_id: order.id,
            status: "PAID_HELD",
          });
          await notify(order.seller_id, "PAYMENT_COMMIT", {
            order_id: order.id,
            status: "PAID_HELD",
          });
        } catch (notifyError) {
          console.warn(
            "notify_payment_commit_error",
            notifyError?.message || notifyError
          );
        }
        await logAudit(order.buyer_id, "PAYMENT_COMMIT", "order", order.id, {
          authorization_code: commitResponse.authorization_code,
        });
      } else {
        await commitOrderStatus(order, "FAILED");
        try {
          await notify(order.buyer_id, "PAYMENT_FAIL", {
            order_id: order.id,
            status: "FAILED",
            code: commitResponse.response_code,
          });
        } catch (notifyError) {
          console.warn(
            "notify_payment_fail_error",
            notifyError?.message || notifyError
          );
        }
        await logAudit(order.buyer_id, "PAYMENT_FAIL", "order", order.id, {
          code: commitResponse.response_code,
        });
      }
    }

    return redirectToResult(res, approved ? "success" : "failed", payment.order_id, {
      amount: commitResponse.amount,
      code: commitResponse.response_code,
    });
  } catch (err) {
    console.error("webpay_commit_error", err?.message || err);
    console.error("webpay_commit_error", err?.message || err);
    return redirectToResult(res, "error", "", { message: err?.message || "commit_exception" });
  }
}

export const webpayInit = createTransaction;
export const webpayCommit = commitTransaction;

export default {
  createTransaction,
  commitTransaction,
  webpayInit: createTransaction,
  webpayCommit: commitTransaction,
};
