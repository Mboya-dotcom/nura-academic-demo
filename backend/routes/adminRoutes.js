import { Router } from 'express';
import { body, param } from 'express-validator';
import { adminListOrders, markCashCollected, updateOrderStatus } from '../controllers/orderController.js';
import { analytics, listAdminProducts, listContactMessages, listCustomers, listRecentPayments, updateCustomer } from '../controllers/adminController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { productImageUpload } from '../middleware/upload.js';
import { createProduct, deleteProduct, updateProduct } from '../controllers/productController.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/analytics', analytics);
router.get('/products', listAdminProducts);
router.post('/products',
  productImageUpload,
  body('productName').trim().isLength({ min: 2, max: 160 }),
  body('slug').optional().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ max: 160 }),
  body('description').trim().isLength({ min: 10, max: 5000 }),
  body('price').isFloat({ min: 0 }),
  body('category').isMongoId(),
  body('stock').isInt({ min: 0 }),
  body('specifications').optional().isString().isLength({ max: 2000 }),
  body('image').optional().isURL({ protocols: ['https'], require_protocol: true }),
  validate,
  asyncHandler(createProduct)
);
router.put('/products/:id',
  productImageUpload,
  param('id').isMongoId(),
  body('productName').optional().trim().isLength({ min: 2, max: 160 }),
  body('slug').optional().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ max: 160 }),
  body('description').optional().trim().isLength({ min: 10, max: 5000 }),
  body('price').optional().isFloat({ min: 0 }),
  body('category').optional().isMongoId(),
  body('stock').optional().isInt({ min: 0 }),
  body('specifications').optional().isString().isLength({ max: 2000 }),
  body('image').optional().isURL({ protocols: ['https'], require_protocol: true }),
  validate,
  asyncHandler(updateProduct)
);
router.delete('/products/:id', param('id').isMongoId(), validate, asyncHandler(deleteProduct));

router.get('/orders', adminListOrders);
router.patch('/orders/:id/status',
  param('id').isMongoId(),
  body('orderStatus').isIn(['processing', 'shipped', 'delivered', 'cancelled']),
  validate,
  asyncHandler(updateOrderStatus)
);
router.patch('/orders/:id/cash-collected', param('id').isMongoId(), validate, asyncHandler(markCashCollected));

router.get('/users', listCustomers);
router.patch('/users/:id',
  param('id').isMongoId(),
  body('isActive').isBoolean(),
  validate,
  asyncHandler(updateCustomer)
);
router.get('/payments', listRecentPayments);
router.get('/contact-messages', listContactMessages);

export default router;
