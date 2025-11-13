import express from "express";
import {
  createProduct,
  getProductById,
  listProducts,
  updateProduct,
  deleteProduct,
} from "../controllers/productController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { makeUpload } from "../middleware/upload.js";
const uploadProductImage = makeUpload('products');

const router = express.Router();

router.get("/", listProducts);
router.get("/:id", getProductById);
router.post("/", verifyToken, uploadProductImage.single('image'), createProduct);
router.put("/:id", verifyToken, uploadProductImage.single('image'), updateProduct);
router.delete("/:id", verifyToken, deleteProduct);

export default router;
