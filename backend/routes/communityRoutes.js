import { Router } from 'express';
import { body } from 'express-validator';
import { latestReviews, submitContact, subscribeNewsletter } from '../controllers/communityController.js';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();
const messageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many submissions. Please try again later.' }
});

router.get('/reviews/latest', asyncHandler(latestReviews));
router.post('/contact',
  messageLimiter,
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').isEmail().normalizeEmail(),
  body('subject').trim().isLength({ min: 3, max: 160 }),
  body('message').trim().isLength({ min: 10, max: 4000 }),
  validate,
  asyncHandler(submitContact)
);
router.post('/newsletter',
  messageLimiter,
  body('email').isEmail().normalizeEmail(),
  validate,
  asyncHandler(subscribeNewsletter)
);

export default router;
