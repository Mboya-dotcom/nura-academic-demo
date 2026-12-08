import { Router } from 'express';
import { body } from 'express-validator';
import { updatePassword, updateProfile } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();

router.use(requireAuth);
router.get('/profile', (req, res) => {
  const { id, fullName, email, phone, address, role } = req.user;
  res.json({ user: { id, fullName, email, phone, address, role } });
});
router.put('/profile',
  body('fullName').optional().trim().isLength({ min: 2, max: 100 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('address').optional().trim().isLength({ max: 300 }),
  validate,
  asyncHandler(updateProfile)
);
router.put('/profile/password',
  body('currentPassword').isLength({ min: 1, max: 128 }),
  body('newPassword').isStrongPassword({ minLength: 10, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 }),
  validate,
  asyncHandler(updatePassword)
);

export default router;
