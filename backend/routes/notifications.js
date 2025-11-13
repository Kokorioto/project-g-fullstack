import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { listNotifications, markRead } from '../services/notifications.js';

const router = express.Router();

router.use(verifyToken);
router.get('/', listNotifications);
router.post('/:id/read', markRead);

export default router;

