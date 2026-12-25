import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../middleware/auth';
import analyticsRoutes from './analytics';
import productRoutes from './products';
import orderRoutes from './orders';
import couponRoutes from './coupons';
import shippingRoutes from './shipping';

const router = Router();

router.use(requireAuth, requireAdmin);
router.use('/analytics', analyticsRoutes);
router.use('/products', productRoutes);
router.use('/orders', orderRoutes);
router.use('/coupons', couponRoutes);
router.use('/shipping-zones', shippingRoutes);

export default router;
