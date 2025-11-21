import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

const plans = [
  { id: "free", title: "Plan Gratuito", price_clp: 0, perks: ["Publicaciones básicas", "Acceso a subastas públicas"] },
  {
    id: "pro",
    title: "Plan Pro",
    price_clp: 5000,
    perks: ["Publicaciones ilimitadas", "Prioridad en soporte", "Subastas privadas y herramientas avanzadas"],
  },
];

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

  try {
    await pool.query("BEGIN");
    const { rows } = await pool.query(
      `SELECT wallet_balance_clp, premium_plan FROM users WHERE id=$1 FOR UPDATE`,
      [userId]
    );
    if (rows.length === 0) {
      await pool.query("ROLLBACK");
      return res.status(404).json({ message: "Usuario no encontrado" });
    }
    const currentBalance = Number(rows[0].wallet_balance_clp || 0);
    if (price > 0 && currentBalance < price) {
      await pool.query("ROLLBACK");
      return res.status(409).json({ message: "No tienes saldo suficiente en tu wallet" });
    }

    if (price > 0) {
      await pool.query(
        `UPDATE users
         SET wallet_balance_clp = wallet_balance_clp - $1,
             premium_plan = $2,
             premium_since = now(),
             premium_until = $3,
             updated_at = now()
         WHERE id=$4`,
        [price, target.id, until.toISOString(), userId]
      );
      await pool.query(
        `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
         VALUES ($1,$2,$3,$4,$5)`,
        [userId, "PLAN_CHARGE", -price, target.id, `Cobro plan ${target.title}`]
      );
    } else {
      await pool.query(
        `UPDATE users
         SET premium_plan = $1,
             premium_since = now(),
             premium_until = NULL,
             updated_at = now()
         WHERE id=$2`,
        [target.id, userId]
      );
    }
    await logAudit(userId, "PLAN_SUBSCRIBE", "users", userId, { plan: target.id, price });
    await pool.query("COMMIT");

    return getMyPlan(req, res, next);
  } catch (err) {
    await pool.query("ROLLBACK");
    return next(err);
  }
}

export default {
  listPlans,
  getMyPlan,
  subscribePlan,
};
