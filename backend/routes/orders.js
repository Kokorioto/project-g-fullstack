import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { createOrder, listMyOrders, listMySales, payOrder } from "../controllers/orderController.js";

const router = express.Router();

router.post("/", verifyToken, createOrder);
router.get("/mine", verifyToken, listMyOrders);
router.get("/sales", verifyToken, listMySales);
router.post("/:id/pay", verifyToken, payOrder);

export default router;
