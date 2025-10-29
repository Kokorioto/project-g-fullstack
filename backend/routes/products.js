import express from "express";
import {
  createProduct,
  getProductById,
  listProducts,
} from "../controllers/productController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", listProducts);
router.get("/:id", getProductById);
router.post("/", verifyToken, createProduct);

export default router;
