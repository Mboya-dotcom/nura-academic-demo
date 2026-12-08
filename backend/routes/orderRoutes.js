import { Router } from 'express';
import { body, param } from 'express-validator';
import { cancelOrder, createOrder, getOrder, listOrders } from '../controllers/orderController.js';
import { requireAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/', asyncHandler(listOrders));
router.post('/',
  body('products').isArray({ min: 1, max: 30 }),
  body('products.*.productId').isMongoId(),
  body('products.*.quantity').isInt({ min: 1, max: 50 }),
  body('shippingAddress.fullName').trim().isLength({ min: 2, max: 100 }),
  body('shippingAddress.email').isEmail(),
  body('shippingAddress.phone').trim().isLength({ min: 7, max: 30 }),
  body('shippingAddress.address').trim().isLength({ min: 5, max: 300 }),
  body('shippingAddress.city').trim().isLength({ min: 2, max: 100 }),
  body('shippingAddress.postalCode').optional().trim().isLength({ max: 30 }),
  body('shippingAddress.country').trim().isLength({ min: 2, max: 100 }),
  body('paymentMethod').isIn(['mpesa', 'card', 'cod']),
  validate,
  asyncHandler(createOrder)
);
router.get('/:id', param('id').isMongoId(), validate, asyncHandler(getOrder));
router.patch('/:id/cancel', param('id').isMongoId(), validate, asyncHandler(cancelOrder));

export default router;
