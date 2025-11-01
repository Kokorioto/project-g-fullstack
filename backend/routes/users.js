import express from "express";
import rateLimit from "express-rate-limit";
import { registerUser, loginUser, getMe, getMyVerificationStatus, requestVerification } from "../controllers/userController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", registerUser);
router.post("/login", loginLimiter, loginUser);
router.get("/me", verifyToken, getMe);
router.get("/me/verification", verifyToken, getMyVerificationStatus);
router.post("/me/verify-request", verifyToken, requestVerification);

export default router;
