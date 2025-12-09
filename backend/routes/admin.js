import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";
import { requireRole } from "../middlewares/roleMiddleware.js";
import {
  adminListUsers,
  adminCreateUser,
  adminUpdateUser,
  adminSuspendUser,
  adminListVerifications,
  adminApproveVerification,
  adminRejectVerification,
  resolveDispute,
  adminOrderMessages,
  adminListPayoutRequests,
  adminUpdatePayoutStatus,
  adminUpdateKycStatus,
  adminPlatformFinanceSummary,
} from "../controllers/adminController.js";

const router = express.Router();

// Usuarios
router.get("/users", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminListUsers);
router.post("/users", verifyToken, updateLastSeen, requireRole("admin"), adminCreateUser);
router.patch("/users/:id", verifyToken, updateLastSeen, requireRole("admin"), adminUpdateUser);
router.delete("/users/:id", verifyToken, updateLastSeen, requireRole("admin"), adminSuspendUser);

// Verificaciones KYC
router.get("/verifications", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminListVerifications);
router.post("/verifications/:id/approve", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminApproveVerification);
router.post("/verifications/:id/reject", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminRejectVerification);

router.get("/payouts", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminListPayoutRequests);
router.post("/payouts/:id/status", verifyToken, updateLastSeen, requireRole("admin"), adminUpdatePayoutStatus);
router.post("/users/:id/kyc", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminUpdateKycStatus);
router.get("/finance/platform/summary", verifyToken, updateLastSeen, requireRole("admin"), adminPlatformFinanceSummary);

// Disputas
router.post("/disputes/:id/resolve", verifyToken, updateLastSeen, requireRole("admin"), resolveDispute);
// Evidencia: obtener mensajes del chat de una orden
router.get("/orders/:id/messages", verifyToken, updateLastSeen, requireRole("admin", "moderator"), adminOrderMessages);

export default router;
