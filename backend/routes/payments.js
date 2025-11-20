import express from 'express';
import { rateLimit } from '../middleware/rateLimit.js';
import { idempotency } from '../middleware/idempotency.js';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { webpayInit, webpayCommit, webpayCallback } from '../controllers/paymentController.js';

const router = express.Router();

router.post(
  '/webpay/init',
  verifyToken,
  rateLimit({ windowMs: 60_000, max: 10 }),
  idempotency,
  webpayInit
);
router.post(
  '/webpay/commit',
  verifyToken,
  rateLimit({ windowMs: 60_000, max: 20 }),
  idempotency,
  webpayCommit
);
router.route('/webpay/callback').post(webpayCallback).get(webpayCallback);

export default router;

/*
# Montar en server.js:
# import paymentsRouter from './routes/payments.js';
# app.use('/api/payments', paymentsRouter);

# Pruebas:
# http POST :3001/api/payments/webpay/init Authorization:"Bearer <jwt_buyer>" order_id:=1 Idempotency-Key:abc-123
# http POST :3001/api/payments/webpay/commit Authorization:"Bearer <jwt_buyer>" token="TBK_SIM_XXXX" order_id:=1 success:=true
*/

