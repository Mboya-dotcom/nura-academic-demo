import { Router } from 'express';
import { body, param } from 'express-validator';
import { getPayment, initiatePayment, mpesaCallback } from '../controllers/paymentController.js';
import { requireAuth } from '../middleware/auth.js';
import { paymentLimiter } from '../middleware/rateLimits.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();
router.post('/', requireAuth, paymentLimiter, body('orderId').isMongoId(), validate, asyncHandler(initiatePayment));
router.get('/:id', requireAuth, param('id').isMongoId(), validate, asyncHandler(getPayment));
router.post('/mpesa/callback', asyncHandler(mpesaCallback));

export default router;
