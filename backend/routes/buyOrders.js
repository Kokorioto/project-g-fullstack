import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { updateLastSeen } from '../middlewares/updateLastSeen.js';
import {
  createBuyOrder,
  listBuyOrders,
  listMyBuyOrders,
  cancelBuyOrder,
} from '../controllers/buyOrderController.js';

const router = express.Router();

router.use(verifyToken, updateLastSeen);

router.get('/', listBuyOrders);
router.get('/mine', listMyBuyOrders);
router.post('/', createBuyOrder);
router.patch('/:id/cancel', cancelBuyOrder);

export default router;
