import express from 'express';
import { rateLimit } from "../middleware/rateLimit.js";
import { idempotency } from "../middleware/idempotency.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import {
  createTransaction,
  commitTransaction,
} from "../controllers/paymentController.js";

const router = express.Router();

router.post(
  "/webpay/create",
  verifyToken,
  rateLimit({ windowMs: 60_000, max: 10 }),
  idempotency,
  createTransaction
);

router.post(
  "/webpay/commit",
  rateLimit({ windowMs: 60_000, max: 60 }),
  commitTransaction
);

router.get(
  "/webpay/commit",
  rateLimit({ windowMs: 60_000, max: 120 }),
  commitTransaction
);

export default router;

/*
# Montar en server.js:
# import paymentsRouter from './routes/payments.js';
# app.use('/api/payments', paymentsRouter);

# Pruebas:
# http POST :3001/api/payments/webpay/create Authorization:"Bearer <jwt_buyer>" order_id:=1 Idempotency-Key:abc-123
# Webpay llamar� a /api/payments/webpay/commit (sin autenticaci�n) con token_ws
*/

