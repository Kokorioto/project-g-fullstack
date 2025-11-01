import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";
import {
  adminListUsers,
  adminCreateUser,
  adminUpdateUser,
  adminSuspendUser,
  adminListVerifications,
  adminApproveVerification,
  adminRejectVerification,
} from "../controllers/adminController.js";

const router = express.Router();

// Usuarios
router.get("/users", verifyToken, requireRole("admin", "moderator"), adminListUsers);
router.post("/users", verifyToken, requireRole("admin"), adminCreateUser);
router.patch("/users/:id", verifyToken, requireRole("admin"), adminUpdateUser);
router.delete("/users/:id", verifyToken, requireRole("admin"), adminSuspendUser);

// Verificaciones KYC
router.get("/verifications", verifyToken, requireRole("admin", "moderator"), adminListVerifications);
router.post("/verifications/:id/approve", verifyToken, requireRole("admin", "moderator"), adminApproveVerification);
router.post("/verifications/:id/reject", verifyToken, requireRole("admin", "moderator"), adminRejectVerification);

export default router;

