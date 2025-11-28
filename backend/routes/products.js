import express from "express";
import {
  createProduct,
  getProductById,
  listProducts,
  updateProduct,
  deleteProduct,
  listGames,
  askListingQuestion,
  listListingQuestions,
  answerListingQuestion,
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
router.get("/:id/questions", verifyToken, listListingQuestions);
router.post("/:id/questions/:questionId/answer", verifyToken, answerListingQuestion);

export default router;
