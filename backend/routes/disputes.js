import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { updateLastSeen } from '../middlewares/updateLastSeen.js';
import { requireRole } from '../middlewares/roleMiddleware.js';
import {
  createDispute,
  getDispute,
  listDisputes,
  resolveDispute,
  assignDisputeModerator,
} from '../controllers/disputeController.js';

const router = express.Router();

router.use(verifyToken, updateLastSeen);

router.post('/', createDispute);
router.get('/', requireRole('admin', 'moderator'), listDisputes);
router.get('/:id', getDispute);
router.patch('/:id/resolve', requireRole('admin', 'moderator'), resolveDispute);
router.post('/:id/assign', requireRole('admin', 'moderator'), assignDisputeModerator);

export default router;
