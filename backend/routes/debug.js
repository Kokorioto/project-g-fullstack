import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";
import { pool } from "../config/db.js";
import { listOrderMessages } from "../controllers/chatController.js";
import { getOrderDetail } from "../controllers/orderController.js";

const router = express.Router();

// Endpoint de debug de evidencia (solo admin/moderador)
router.get("/orders/:id/evidence", verifyToken, requireRole("admin", "moderator"), async (req, res, next) => {
  const { id } = req.params;
  try {
    const order = await pool.query(
      `SELECT id, delivery_payload, has_evidence, delivery_started_at, updated_at, created_at
       FROM orders
       WHERE id=$1`,
      [id]
    );
    const evidences = await pool.query(
      `SELECT id, order_id, uploader_id, file_url, file_type, created_at
       FROM order_delivery_files
       WHERE order_id=$1
       ORDER BY created_at DESC`,
      [id]
    );

    // Reusar getOrderDetail para construir seller_evidence sin exponer más lógica nueva
    // Capturar payload de getOrderDetail sin responder dos veces
    let detail = null;
    const mockRes = {
      json: (body) => {
        detail = body;
        return body;
      },
      status: (code) => mockRes, // no-op chaining
      setHeader: () => {},
    };
    const reqClone = { ...req, params: { id }, user: req.user };
    await getOrderDetail(reqClone, mockRes, next);

    return res.json({
      debug: "order_delivery_files",
      order_id: id,
      order_payload: order.rows?.[0] || null,
      evidences: order.rows?.[0]?.delivery_payload || null,
      evidence_files: evidences.rows || [],
      seller_evidence: detail?.seller_evidence || null,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
