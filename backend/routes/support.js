import express from "express";
import { sendSupportMessage } from "../controllers/supportController.js";

const router = express.Router();

// Endpoint público para consultas de soporte
router.post("/contact", sendSupportMessage);

export default router;
