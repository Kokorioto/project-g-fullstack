import express from "express";
import rateLimit from "express-rate-limit";
import {
  registerUser,
  loginUser,
  getMe,
  getMyVerificationStatus,
  requestVerification,
  getPublicProfile,
  getUserPresence,
  getUsersPresence,
  getFinancialProfile,
  updateFinancialProfile,
  listMyPayoutRequests,
  requestPayout,
} from "../controllers/userController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", registerUser);
router.post("/login", loginLimiter, loginUser);
router.get("/presence", getUsersPresence);
router.get("/:id/presence", getUserPresence);
router.get("/:id/public-profile", getPublicProfile);

router.use(verifyToken, updateLastSeen);
router.get("/me", getMe);
router.get("/me/verification", getMyVerificationStatus);
router.post("/me/verify-request", requestVerification);
router.get("/me/financial", getFinancialProfile);
router.put("/me/financial", updateFinancialProfile);
router.get("/me/payouts", listMyPayoutRequests);
router.post("/me/payouts", requestPayout);

export default router;
