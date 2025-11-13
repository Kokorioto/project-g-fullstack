import { pool } from '../config/db.js';
import { logAudit } from '../utils/audit.js';
import { canTransition } from '../services/orderState.js';
import { finalizeIdempotency } from '../middleware/idempotency.js';
import { notify } from '../services/notifications.js';

/**
 * POST /payments/webpay/init
 * body: { order_id }
 * Accion: crea payments INIT y pasa orden a PAYMENT_PENDING; retorna url+token simulados
 */
export async function webpayInit(req, res, next) {
  const buyerId = req.user.id;
  const { order_id } = req.body || {};
  try {
    if (!order_id) { const e = new Error('order_id requerido'); e.status=422; throw e; }
    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [order_id]);
    if (q.rowCount === 0) { const e = new Error('Orden no existe'); e.status=404; throw e; }
    const o = q.rows[0];
    if (String(o.buyer_id) !== String(buyerId)) { const e = new Error('No autorizado'); e.status=403; throw e; }

    if (!canTransition(o.status, 'PAYMENT_PENDING')) { const e = new Error(`No se puede iniciar pago en estado ${o.status}`); e.status=409; throw e; }

    // crea registro de pago si no existe (compat schema: provider_tx_id, amount_clp)
    await pool.query(
      `INSERT INTO payments(order_id, status, provider, amount_clp)
       VALUES ($1,'INIT','WEBPAY_PLUS', (SELECT unit_price_clp*quantity FROM orders WHERE id=$1))
       ON CONFLICT (order_id) DO NOTHING`,
      [order_id]
    );

    const token = `TBK_SIM_${Math.random().toString(36).slice(2,10)}`;
    await pool.query('UPDATE payments SET provider_tx_id=$1 WHERE order_id=$2', [token, order_id]);
    await pool.query("UPDATE orders SET status='PAYMENT_PENDING', updated_at=now() WHERE id=$1", [order_id]);

    await logAudit(buyerId, 'PAYMENT_INIT', 'order', order_id, { token: `${token.slice(0,6)}***` });

    const payload = { url: '/webpay/sandbox', token, order_id };
    await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
    return res.json(payload);
  } catch (e) { next(e); }
}

/**
 * POST /payments/webpay/commit
 * body: { token, order_id, success: boolean }
 * Accion: si success true -> COMMITTED y orden a PAID_HELD
 */
export async function webpayCommit(req, res, next) {
  const userId = req.user.id; // comprador o backend-bot según tu auth
  const { token, order_id, success } = req.body || {};
  try {
    const p = await pool.query('SELECT * FROM payments WHERE order_id=$1', [order_id]);
    if (p.rowCount === 0) { const e = new Error('Pago no existe'); e.status=404; throw e; }
    const pay = p.rows[0];
    if (token !== pay.provider_tx_id) { const e = new Error('Token inválido'); e.status=400; throw e; }

    const q = await pool.query('SELECT * FROM orders WHERE id=$1', [order_id]);
    const o = q.rows[0];

    if (!canTransition(o.status, success ? 'PAID_HELD' : 'CANCELLED')) {
      const e = new Error(`No se puede confirmar pago en estado ${o.status}`); e.status=409; throw e;
    }

    if (success) {
      await pool.query("UPDATE payments SET status='COMMITTED', updated_at=now() WHERE order_id=$1", [order_id]);
      await pool.query("UPDATE orders SET status='PAID_HELD', updated_at=now() WHERE id=$1", [order_id]);
      await logAudit(userId, 'PAYMENT_COMMIT', 'order', order_id, { ok: true });
      // Notificar a comprador y vendedor
      try {
        const ord = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [order_id]);
        if (ord.rowCount) {
          const { buyer_id, seller_id } = ord.rows[0];
          await notify(buyer_id, 'PAYMENT_COMMIT', { order_id, status: 'PAID_HELD' });
          await notify(seller_id, 'PAYMENT_COMMIT', { order_id, status: 'PAID_HELD' });
        }
      } catch {}
      const payload = { ok: true, order_id, status: 'PAID_HELD' };
      await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
      return res.json(payload);
    } else {
      await pool.query("UPDATE payments SET status='FAILED', updated_at=now() WHERE order_id=$1", [order_id]);
      await pool.query("UPDATE orders SET status='CANCELLED', updated_at=now() WHERE id=$1", [order_id]);
      await logAudit(userId, 'PAYMENT_FAIL', 'order', order_id, { ok: false });
      // Notificar al comprador
      try {
        const ord = await pool.query('SELECT buyer_id FROM orders WHERE id=$1', [order_id]);
        if (ord.rowCount) {
          const { buyer_id } = ord.rows[0];
          await notify(buyer_id, 'PAYMENT_FAIL', { order_id, status: 'CANCELLED' });
        }
      } catch {}
      const payload = { ok: false, order_id, status: 'CANCELLED' };
      await finalizeIdempotency(req._idemKey, req.originalUrl, payload);
      return res.json(payload);
    }
  } catch (e) { next(e); }
}

export default { webpayInit, webpayCommit };

/*
# Ejemplo (simulado):
# 1) init
# http POST :3001/api/payments/webpay/init Authorization:"Bearer <jwt_buyer>" order_id:=1 Idempotency-Key:abc-123

# 2) commit ok
# http POST :3001/api/payments/webpay/commit Authorization:"Bearer <jwt_buyer>" token="TBK_SIM_XXXX" order_id:=1 success:=true
*/
