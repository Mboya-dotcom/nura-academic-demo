import { Router } from 'express';
import { body } from 'express-validator';
import { login, logout, me, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import asyncHandler from '../utils/asyncHandler.js';
import { loginLimiter } from '../middleware/rateLimits.js';

const router = Router();

router.post('/register',
  body('fullName').trim().isLength({ min: 2, max: 100 }).withMessage('Enter your full name.'),
  body('email').isEmail().normalizeEmail().withMessage('Enter a valid email address.'),
  body('password').isStrongPassword({ minLength: 10, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 }).withMessage('Use at least 10 characters, including upper- and lowercase letters, a number, and a symbol.'),
  validate,
  asyncHandler(register)
);

router.post('/login',
  loginLimiter,
  body('email').isEmail().normalizeEmail().withMessage('Enter a valid email address.'),
  body('password').isLength({ min: 1, max: 128 }).withMessage('Enter your password.'),
  validate,
  asyncHandler(login)
);

router.post('/logout', logout);
router.get('/me', requireAuth, me);

export default router;
