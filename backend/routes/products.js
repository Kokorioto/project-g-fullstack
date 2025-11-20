import express from "express";
import {
  createProduct,
  getProductById,
  listProducts,
  updateProduct,
  deleteProduct,
  listGames,
  askListingQuestion,
} from "../controllers/productController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { makeUpload } from "../middleware/upload.js";
const uploadProductImage = makeUpload('products');

const router = express.Router();

router.get("/", listProducts);
router.get("/games", listGames);
router.get("/:id", getProductById);
router.post("/", verifyToken, uploadProductImage.single('image'), createProduct);
router.put("/:id", verifyToken, uploadProductImage.single('image'), updateProduct);
router.delete("/:id", verifyToken, deleteProduct);
router.post("/:id/questions", verifyToken, askListingQuestion);

export default router;
