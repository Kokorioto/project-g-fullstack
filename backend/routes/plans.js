import express from "express";
import { getMyPlan, listPlans, subscribePlan } from "../controllers/planController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";

const router = express.Router();

router.use(verifyToken, updateLastSeen);

router.get("/", listPlans);
router.get("/me", getMyPlan);
router.post("/subscribe", subscribePlan);

export default router;
