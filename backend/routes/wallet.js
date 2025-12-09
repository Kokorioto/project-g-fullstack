import express from "express";
import { creditWallet, debitWallet, getWallet } from "../controllers/walletController.js";
import { topupInit, topupCommit, topupCallback } from "../controllers/walletTopupController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { idempotency } from "../middleware/idempotency.js";

const router = express.Router();

router.get("/", verifyToken, updateLastSeen, getWallet);
router.post("/credit", verifyToken, updateLastSeen, creditWallet);
router.post("/debit", verifyToken, updateLastSeen, debitWallet);

// Webpay topup (recarga de wallet)
// Compat: aceptar sin /init
router.post(
  "/topup/webpay",
  verifyToken,
  updateLastSeen,
  rateLimit({ windowMs: 60_000, max: 10 }),
  idempotency,
  topupInit
);
router.post(
  "/topup/webpay/init",
  verifyToken,
  updateLastSeen,
  rateLimit({ windowMs: 60_000, max: 10 }),
  idempotency,
  topupInit
);
router.post(
  "/topup/webpay/commit",
  verifyToken,
  updateLastSeen,
  rateLimit({ windowMs: 60_000, max: 20 }),
  idempotency,
  topupCommit
);
router.route("/topup/webpay/callback").post(topupCallback).get(topupCallback);

export default router;
