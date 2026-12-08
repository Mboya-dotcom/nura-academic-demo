import { Router } from 'express';
import { body } from 'express-validator';
import { createCategory, listCategories } from '../controllers/categoryController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();
router.get('/', listCategories);
router.post('/',
  requireAuth, requireAdmin,
  body('categoryName').trim().isLength({ min: 2, max: 80 }),
  body('slug').optional().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).isLength({ max: 100 }),
  body('description').optional().trim().isLength({ max: 500 }),
  body('image').optional().isURL({ protocols: ['https'], require_protocol: true }),
  validate,
  asyncHandler(createCategory)
);

export default router;
