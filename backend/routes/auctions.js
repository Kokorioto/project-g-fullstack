import express from "express";
import {
  closeAuction,
  getAuction,
  listLiveAuctions,
  placeBid,
  startAuction,
  updateAuctionPreview,
  enterAuctionView,
  leaveAuctionView,
} from "../controllers/auctionController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", listLiveAuctions);
router.get("/:id", getAuction);
router.post("/", verifyToken, startAuction);
router.post("/:id/bids", verifyToken, placeBid);
router.post("/:id/close", verifyToken, closeAuction);
router.patch("/:id/preview", verifyToken, updateAuctionPreview);
router.post("/:id/viewers/enter", enterAuctionView);
router.post("/:id/viewers/leave", leaveAuctionView);

export default router;
