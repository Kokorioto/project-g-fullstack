import express from 'express';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { createOrder, deliverOrder, confirmOrder, openDispute, listMyOrders, listMySales } from '../controllers/orderController.js';

const router = express.Router();

router.use(verifyToken);

router.get('/mine', listMyOrders);
router.get('/sales', listMySales);

router.post('/', createOrder);
router.post('/:id/deliver', deliverOrder);
router.post('/:id/confirm', confirmOrder);
router.post('/:id/dispute', openDispute);

// opcional: proteger más
router.post('/:id/pay', rateLimit({ windowMs: 60_000, max: 10 }), (_req,_res)=>{ /* legacy-pay simulado si existe */ });

export default router;

/*
# Verificar que /api/orders/... quede montado en server.js como app.use('/api/orders', ordersRouter)

# PRUEBAS
# Crear orden
# http POST :3001/api/orders Authorization:"Bearer <jwt>" product_id:=1

# Entregar
# http POST :3001/api/orders/1/deliver Authorization:"Bearer <jwt_vendedor>" delivery_payload:='{"license":"XXXX-YYYY"}'

# Confirmar
# http POST :3001/api/orders/1/confirm Authorization:"Bearer <jwt>"

# Disputar
# http POST :3001/api/orders/1/dispute Authorization:"Bearer <jwt>" reason="No funciona"
*/
