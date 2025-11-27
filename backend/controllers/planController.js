import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { createWebpayTransaction } from "../services/webpayPlus.js";
import { finalizeIdempotency } from "../middleware/idempotency.js";

const plans = [
  { id: "free", title: "Plan Gratuito", price_clp: 0, perks: ["Publicaci?nes básicas", "Acceso a subastas públicas"] },
  {
    id: "pro",
    title: "Plan Pro",
    price_clp: 5000,
    perks: ["Publicaci?nes ilimitadas", "Prioridad en soporte", "Subastas privadas y herramientas avanzadas"],
  },
];

const BACKEND_BASE_URL = process.env.BACKEND_BASE_URL || null;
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

export const listPlans = (_req, res) => res.json(plans);

export async function getMyPlan(req, res, next) {
  const userId = req.user.id;
  try {
    const { rows } = await pool.query(
      `SELECT premium_plan, premium_since, premium_until, wallet_balance_clp
       FROM users WHERE id=$1`,
      [userId]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const row = rows[0];
    return res.json({
      plan: row.premium_plan || "free",
      premium_since: row.premium_since,
      premium_until: row.premium_until,
      balance_clp: Number(row.wallet_balance_clp || 0),
    });
  } catch (err) {
    return next(err);
  }
}

export async function subscribePlan(req, res, next) {
  const userId = req.user.id;
  const planId = req.body?.planId || req.body?.plan || "free";
  const target = plans.find((p) => p.id === planId);
  if (!target) return res.status(422).json({ message: "Plan no válido" });

  const price = Number(target.price_clp || 0);
  const now = new Date();
  const until = price > 0 ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) : null;

  // Siempre Webpay para planes de pago
  if (price > 0) {
    try {
      await pool.query("BEGIN");
      const { rows } = await pool.query(
        `INSERT INTO wallet_topups (user_id, amount_clp, status, provider, note)
         VALUES ($1,$2,'INIT','WEBPAY_PLUS',$3)
         RETURNING id, amount_clp`,
        [userId, price, `plan:${target.id}`]
      );
      const topup = rows[0];
      const buyOrder = `PGPLAN${String(topup.id).replace(/-/g, "").slice(-20)}`.toUpperCase();
      const sessionId = String(userId);
      const returnUrl = buildBackendUrl("/api/wallet/topup/webpay/callback", req);
      const tx = await createWebpayTransaction(buyOrder, sessionId, price, returnUrl);

      await pool.query(
        `UPDATE wallet_topups SET payment_token=$1, raw=$2::jsonb WHERE id=$3`,
        [tx.token, JSON.stringify({ init: tx, plan: target.id }), topup.id]
      );
      await logAudit(userId, "PLAN_WEBPAY_INIT", "wallet_topup", topup.id, {
        plan: target.id,
        amount: price,
        token: `${tx.token.slice(0, 6)}***`,
      });
      await pool.query("COMMIT");
      const payload = { url: tx.url, token: tx.token, topup_id: topup.id, plan: target.id, method: "webpay" };
      if (req._idemKey) await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
      return res.json(payload);
    } catch (err) {
      try {
        await pool.query("ROLLBACK");
      } catch {}
      return next(err);
    }
  }

  // Plan gratuito
  try {
    await pool.query(
      `UPDATE users
       SET premium_plan = $1,
           premium_since = now(),
           premium_until = NULL,
           updated_at = now()
       WHERE id=$2`,
      [target.id, userId]
    );
    await logAudit(userId, "PLAN_SUBSCRIBE", "users", userId, { plan: target.id, price });
    return getMyPlan(req, res, next);
  } catch (err) {
    return next(err);
  }
}

export default {
  listPlans,
  getMyPlan,
  subscribePlan,
};
