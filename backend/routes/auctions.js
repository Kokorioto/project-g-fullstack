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
  // INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
  listAuctionMessages,
  postAuctionMessage,
  // FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
} from "../controllers/auctionController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { updateLastSeen } from "../middlewares/updateLastSeen.js";

const router = express.Router();

router.use(verifyToken, updateLastSeen);
router.get("/", listLiveAuctions);
// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
router.get("/:id/messages", listAuctionMessages);
router.get("/:id/chat", listAuctionMessages);
router.post("/:id/messages", postAuctionMessage);
router.post("/:id/chat", postAuctionMessage);
// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
router.get("/:id", getAuction);
router.post("/", startAuction);
router.post("/:id/bids", placeBid);
router.post("/:id/close", closeAuction);
router.patch("/:id/preview", updateAuctionPreview);
router.post("/:id/viewers/enter", enterAuctionView);
router.post("/:id/viewers/leave", leaveAuctionView);

export default router;
