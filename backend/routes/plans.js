import express from "express";
import { getMyPlan, listPlans, subscribePlan } from "../controllers/planController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";

const router = express.Router();

router.get("/", verifyToken, updateLastSeen, listPlans);
router.get("/me", verifyToken, updateLastSeen, getMyPlan);
router.post("/subscribe", verifyToken, updateLastSeen, subscribePlan);

export default router;
