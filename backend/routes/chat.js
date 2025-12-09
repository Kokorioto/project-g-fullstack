import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { updateLastSeen } from '../middlewares/updateLastSeen.js';
import { uploadImage } from '../middleware/upload.js';
import { listOrderMessages, postOrderMessage, resolveChatAccess } from '../controllers/chatController.js';
import { pool } from '../config/db.js';

const router = express.Router();

// Limitar auth a rutas de chat para no interceptar todo /api
router.use('/orders/:orderId', verifyToken, updateLastSeen);

// List messages for an order
router.get('/orders/:orderId/messages', listOrderMessages);

// Post a message (text and/or image)
router.post('/orders/:orderId/messages', uploadImage.single('image'), postOrderMessage);

// Mark messages read for this order
router.post('/orders/:orderId/read', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const access = await resolveChatAccess(orderId, req.user);
    if (!access.order) return res.status(404).json({ message: 'Orden no encontrada' });
    if (!access.allow) return res.status(403).json({ message: 'No autorizado' });
    await pool.query(
      `INSERT INTO order_reads(order_id, user_id, last_read_at)
       VALUES ($1,$2, now())
       ON CONFLICT (order_id, user_id) DO UPDATE SET last_read_at=EXCLUDED.last_read_at`,
      [orderId, req.user.id]
    );
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
