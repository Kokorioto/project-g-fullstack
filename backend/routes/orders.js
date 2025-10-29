import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { createOrder, listMyOrders } from "../controllers/orderController.js";

const router = express.Router();

router.post("/", verifyToken, createOrder);
router.get("/mine", verifyToken, listMyOrders);

export default router;

