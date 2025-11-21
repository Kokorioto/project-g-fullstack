import express from "express";
import { getMyPlan, listPlans, subscribePlan } from "../controllers/planController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", listPlans);
router.get("/me", verifyToken, getMyPlan);
router.post("/subscribe", verifyToken, subscribePlan);

export default router;
