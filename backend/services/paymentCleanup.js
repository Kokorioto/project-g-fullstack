import { pool } from "../config/db.js";

const TIMEOUT_MINUTES = Number(process.env.WEBPAY_PENDING_TIMEOUT_MINUTES || 20);
const INTERVAL_MS = Number(process.env.WEBPAY_PENDING_CLEANUP_MS || 60_000);

let timer = null;

async function expirePendingOrders() {
  if (!TIMEOUT_MINUTES || TIMEOUT_MINUTES <= 0) return;
  try {
    const { rows } = await pool.query(
      `
      WITH expired AS (
        SELECT o.id
        FROM orders o
        WHERE o.status = 'PAYMENT_PENDING'
          AND o.updated_at < now() - ($1 * INTERVAL '1 minute')
      ),
      upd_payments AS (
        UPDATE payments
        SET status = 'FAILED', updated_at = now()
        WHERE order_id IN (SELECT id FROM expired)
        RETURNING order_id
      )
      UPDATE orders
      SET status = 'CANCELLED', updated_at = now()
      WHERE id IN (SELECT id FROM expired)
      RETURNING id
      `,
      [TIMEOUT_MINUTES]
    );
    if (rows.length) {
      console.log(
        `Payment cleanup: ${rows.length} orden(es) canceladas por timeout`
      );
    }
  } catch (err) {
    console.error("Payment cleanup failed", err);
  }
}

export function startPaymentCleanup() {
  if (timer) return;
  expirePendingOrders();
  timer = setInterval(expirePendingOrders, INTERVAL_MS);
  if (typeof timer.unref === "function") timer.unref();
}

export default { startPaymentCleanup };
