import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { uploadImage } from '../middleware/upload.js';
import { listOrderMessages, postOrderMessage } from '../controllers/chatController.js';
import { pool } from '../config/db.js';

const router = express.Router();

router.use(verifyToken);

// List messages for an order
router.get('/orders/:orderId/messages', listOrderMessages);

// Post a message (text and/or image)
router.post('/orders/:orderId/messages', uploadImage.single('image'), postOrderMessage);

// Mark messages read for this order
router.post('/orders/:orderId/read', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const oq = await pool.query('SELECT buyer_id, seller_id FROM orders WHERE id=$1', [orderId]);
    if (oq.rowCount === 0) return res.status(404).json({ message: 'Orden no encontrada' });
    const o = oq.rows[0];
    if (String(o.buyer_id) !== String(userId) && String(o.seller_id) !== String(userId)) {
      return res.status(403).json({ message: 'No autorizado' });
    }
    await pool.query(
      `INSERT INTO order_reads(order_id, user_id, last_read_at)
       VALUES ($1,$2, now())
       ON CONFLICT (order_id, user_id) DO UPDATE SET last_read_at=EXCLUDED.last_read_at`,
      [orderId, userId]
    );
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
