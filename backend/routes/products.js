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
import { updateLastSeen } from "../middlewares/updateLastSeen.js";
import { makeUpload } from "../middleware/upload.js";
const uploadProductImage = makeUpload('products');

const router = express.Router();

router.get("/", listProducts);
router.get("/games", listGames);
router.get("/:id", getProductById);
router.post("/", verifyToken, updateLastSeen, uploadProductImage.single('image'), createProduct);
router.put("/:id", verifyToken, updateLastSeen, uploadProductImage.single('image'), updateProduct);
router.delete("/:id", verifyToken, updateLastSeen, deleteProduct);
router.post("/:id/questions", verifyToken, updateLastSeen, askListingQuestion);
router.get("/:id/questions", verifyToken, updateLastSeen, listListingQuestions);
router.post("/:id/questions/:questionId/answer", verifyToken, updateLastSeen, answerListingQuestion);

export default router;
