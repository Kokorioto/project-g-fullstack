import express from "express";
import {
  closeAuction,
  getAuction,
  listLiveAuctions,
  placeBid,
  startAuction,
} from "../controllers/auctionController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", listLiveAuctions);
router.get("/:id", getAuction);
router.post("/", verifyToken, startAuction);
router.post("/:id/bids", verifyToken, placeBid);
router.post("/:id/close", verifyToken, closeAuction);

export default router;
