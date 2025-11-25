import { pool } from "../config/db.js";
import { createWebpayTransaction, commitWebpayTransaction } from "../services/webpayPlus.js";
import { finalizeIdempotency } from "../middleware/idempotency.js";
import { logAudit } from "../utils/audit.js";

const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL || "http://localhost:5173";
const BACKEND_BASE_URL = process.env.BACKEND_BASE_URL || null;

const parseAmount = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
};

const redirectUrl = ({ status, topupId, amount, code, flow = "wallet", plan } = {}) => {
  const url = new URL("/pago", FRONTEND_BASE_URL);
  if (status) url.searchParams.set("status", status);
  url.searchParams.set("flow", flow);
  if (topupId) url.searchParams.set("topup", topupId);
  if (plan) url.searchParams.set("plan", plan);
  if (Number.isFinite(amount)) url.searchParams.set("amount", String(amount));
  if (code !== undefined && code !== null) url.searchParams.set("code", String(code));
  return url.toString();
};

const backendBase = (req) => BACKEND_BASE_URL || `${req.protocol}://${req.get("host")}`;
const buildBackendUrl = (pathname, req) => {
  try {
    return new URL(pathname, backendBase(req)).toString();
  } catch {
    const base = (backendBase(req) || "").replace(/\/+$/, "");
    const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
    return `${base}${path}`;
  }
};

const mapTopup = (row) =>
  row
    ? {
        ...row,
        amount_clp: Number(row.amount_clp),
        note: row.note || null,
      }
    : null;

export async function topupInit(req, res, next) {
  const userId = req.user.id;
  const { amount_clp, amount, note } = req.body || {};
  const parsed = parseAmount(amount_clp ?? amount);
  if (!parsed) {
    const e = new Error("Monto inválido");
    e.status = 422;
    return next(e);
  }
  try {
    await pool.query("BEGIN");
    const { rows } = await pool.query(
      `INSERT INTO wallet_topups (user_id, amount_clp, status, provider, note)
       VALUES ($1,$2,'INIT','WEBPAY_PLUS',$3)
       RETURNING *`,
      [userId, parsed, note || null]
    );
    const topup = mapTopup(rows[0]);

    const buyOrder = `PGTOP${String(topup.id).replace(/-/g, "").slice(-20)}`.toUpperCase();
    const sessionId = String(userId);
    const returnUrl = buildBackendUrl("/api/wallet/topup/webpay/callback", req);
    const tx = await createWebpayTransaction(buyOrder, sessionId, parsed, returnUrl);

    await pool.query(
      `UPDATE wallet_topups SET payment_token=$1, raw=$2::jsonb WHERE id=$3`,
      [tx.token, JSON.stringify({ init: tx }), topup.id]
    );
    await logAudit(userId, "WALLET_TOPUP_INIT", "wallet_topup", topup.id, {
      amount: parsed,
      token: `${tx.token.slice(0, 6)}***`,
    });
    await pool.query("COMMIT");

    const payload = { url: tx.url, token: tx.token, topup_id: topup.id, amount_clp: parsed };
    if (req._idemKey) await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (err) {
    try {
      await pool.query("ROLLBACK");
    } catch {}
    return next(err);
  }
}

async function commitAndCredit(token, { manual = false } = {}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const q = await client.query(
      `SELECT * FROM wallet_topups WHERE payment_token=$1 FOR UPDATE`,
      [token]
    );
    if (q.rowCount === 0) {
      const e = new Error("Recarga no encontrada");
      e.status = 404;
      throw e;
    }
    const topup = q.rows[0];
    if (topup.status === "COMMITTED") {
      await client.query("COMMIT");
      return { success: true, topup: mapTopup(topup), already: true };
    }

    let commitRes = null;
    if (!manual) {
      commitRes = await commitWebpayTransaction(token);
    }
    const ok = manual ? false : commitRes?.response_code === 0;
    const newStatus = ok ? "COMMITTED" : "FAILED";

    await client.query(
      `UPDATE wallet_topups
       SET status=$2, raw = COALESCE(raw,'{}'::jsonb) || $3::jsonb, updated_at=now()
       WHERE id=$1`,
      [topup.id, newStatus, JSON.stringify({ commit: commitRes, manual })]
    );

    let appliedPlan = null;
    if (ok) {
      const isPlan = topup.note && topup.note.startsWith("plan:");
      if (!isPlan) {
        await client.query(
          `UPDATE users SET wallet_balance_clp = wallet_balance_clp + $1, updated_at=now() WHERE id=$2`,
          [topup.amount_clp, topup.user_id]
        );
        await client.query(
          `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
           VALUES ($1,'TOPUP_WEBPAY',$2,$3,$4)`,
          [topup.user_id, topup.amount_clp, topup.id, topup.note || "Recarga Webpay"]
        );
      }
      // Si la recarga está marcada para plan, aplicar plan sin tocar el saldo del usuario
      if (isPlan) {
        const planId = topup.note.split(":")[1]?.trim() || "pro";
        const price = Number(topup.amount_clp || 0);
        const until = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        await client.query(
          `UPDATE users
             SET premium_plan = $1,
                 premium_since = now(),
                 premium_until = $2,
                 updated_at = now()
           WHERE id=$3`,
          [planId, until, topup.user_id]
        );
        appliedPlan = planId;
      }
    }

    await logAudit(topup.user_id, ok ? "WALLET_TOPUP_COMMIT" : "WALLET_TOPUP_FAIL", "wallet_topup", topup.id, {
      amount: Number(topup.amount_clp),
      ok,
    });
    await client.query("COMMIT");
    return { success: ok, topup: mapTopup(topup), commitRes, plan: appliedPlan };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

export async function topupCommit(req, res, next) {
  const { token, success = true } = req.body || {};
  if (!token) return res.status(422).json({ message: "token requerido" });
  try {
    const result = await commitAndCredit(token, { manual: !success });
    const payload = {
      ok: result.success,
      topup_id: result.topup?.id,
      status: result.success ? "COMMITTED" : "FAILED",
    };
    if (req._idemKey) await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function topupCallback(req, res) {
  const token =
    req.body?.token_ws ||
    req.body?.token ||
    req.query?.token_ws ||
    req.query?.token ||
    null;
  const abortedToken =
    req.body?.TBK_TOKEN ||
    req.query?.TBK_TOKEN ||
    null;
  try {
    if (abortedToken) {
      await pool.query(
        `UPDATE wallet_topups SET status='FAILED', raw = COALESCE(raw,'{}'::jsonb) || $2::jsonb, updated_at=now()
         WHERE payment_token=$1`,
        [abortedToken, JSON.stringify({ aborted: true })]
      );
      return res.redirect(redirectUrl({ status: "aborted" }));
    }
    if (!token) {
      return res.redirect(redirectUrl({ status: "error" }));
    }
    const result = await commitAndCredit(token);
    const status = result.success ? "success" : "failed";
    const amount = result.topup?.amount_clp ? Number(result.topup.amount_clp) : undefined;
    const plan = result.topup?.note?.startsWith("plan:") ? result.topup.note.split(":")[1] : undefined;
    const flow = plan ? "plan" : "wallet";
    return res.redirect(
      redirectUrl({
        status,
        topupId: result.topup?.id,
        amount,
        code: result.success ? result.commitRes?.authorization_code ?? 0 : "error",
        plan,
        flow,
      })
    );
  } catch (err) {
    console.error("Topup callback error", err);
    return res.redirect(redirectUrl({ status: "error" }));
  }
}

export default { topupInit, topupCommit, topupCallback };
