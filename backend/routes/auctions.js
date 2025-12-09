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
// INICIO CAMBIO CHAT SUBASTA (AUTH OPCIONAL LECTURA)
import { verifyToken, optionalAuth } from "../middlewares/authMiddleware.js";
// FIN CAMBIO CHAT SUBASTA (AUTH OPCIONAL LECTURA)
import { updateLastSeen } from "../middlewares/updateLastSeen.js";

const router = express.Router();

router.get("/", listLiveAuctions);
// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
router.get("/:id/messages", optionalAuth, listAuctionMessages);
router.get("/:id/chat", optionalAuth, listAuctionMessages);
router.post("/:id/messages", verifyToken, updateLastSeen, postAuctionMessage);
router.post("/:id/chat", verifyToken, updateLastSeen, postAuctionMessage);
// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
router.get("/:id", getAuction);
router.post("/", verifyToken, updateLastSeen, startAuction);
router.post("/:id/bids", verifyToken, updateLastSeen, placeBid);
router.post("/:id/close", verifyToken, updateLastSeen, closeAuction);
router.patch("/:id/preview", verifyToken, updateLastSeen, updateAuctionPreview);
router.post("/:id/viewers/enter", enterAuctionView);
router.post("/:id/viewers/leave", leaveAuctionView);

export default router;
