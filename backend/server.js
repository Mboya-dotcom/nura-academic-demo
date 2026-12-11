import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { unlink } from 'node:fs/promises';
import connectDatabase from './config/database.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import userRoutes from './routes/userRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import communityRoutes from './routes/communityRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { stripeWebhook } from './controllers/paymentController.js';
import { requireAuth, requireAdmin } from './middleware/auth.js';
import asyncHandler from './utils/asyncHandler.js';
import AppError from './utils/AppError.js';
import getBaseUrl from './utils/baseUrl.js';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env') });
export const app = express();
const server = createServer(app);

export function configureApp() {
  const baseUrl = getBaseUrl() || 'http://localhost:3000';
  const allowedOrigins = new Set([
    ...(process.env.FRONTEND_ORIGIN || 'http://localhost:5500').split(',').map(origin => origin.trim()),
    baseUrl
  ]);

  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"]
      }
    }
  }));
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      callback(new AppError(403, 'This origin is not allowed.'));
    }
  }));

  app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), asyncHandler(stripeWebhook));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(mongoSanitize({ replaceWith: '_' }));
  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' }
  }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/config', (req, res) => res.json({
    currency: 'KES',
    shippingFee: Number(process.env.SHIPPING_FEE_KES || 350),
    freeShippingThreshold: Number(process.env.FREE_SHIPPING_THRESHOLD_KES || 5000),
    demoPaymentsEnabled: process.env.DEMO_PAYMENTS_ENABLED === 'true',
    supportEmail: process.env.STORE_SUPPORT_EMAIL || '',
    supportPhone: process.env.STORE_SUPPORT_PHONE || '',
    businessLocation: process.env.STORE_LOCATION || 'Nairobi, Kenya',
    instagramUrl: process.env.STORE_INSTAGRAM_URL || '',
    pinterestUrl: process.env.STORE_PINTEREST_URL || ''
  }));
  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api', communityRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/uploads', express.static(path.join(here, 'uploads'), {
    dotfiles: 'deny',
    index: false,
    maxAge: '1d',
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    }
  }));
  app.use('/admin', requireAuth, requireAdmin, express.static(path.resolve(here, '../admin'), { index: false }));
  app.get('/admin', requireAuth, requireAdmin, (req, res) => res.sendFile(path.resolve(here, '../admin/dashboard.html')));
  app.use(express.static(path.resolve(here, '../frontend'), { index: 'index.html' }));

  app.use((req, res, next) => next(new AppError(404, 'The requested resource was not found.')));
  app.use(async (error, req, res, next) => {
    let status = error.statusCode || error.status || 500;
    let message = error.message || 'An unexpected server error occurred.';
    if (error.code === 11000) {
      status = 409;
      message = 'A record with that value already exists.';
    } else if (error.name === 'ValidationError' || error.name === 'CastError' || error.name === 'MulterError') {
      status = 400;
      message = error.name === 'MulterError' ? 'The uploaded file is invalid or too large.' : message;
    }
    if (req.file?.path) {
      try {
        await unlink(req.file.path);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') console.error(cleanupError);
      }
    }
    if (status >= 500) console.error(error);
    if (res.headersSent) return next(error);
    res.status(status).json({ error: status >= 500 ? 'An unexpected server error occurred.' : message });
  });
}

export async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'generate-a-unique-secret-at-least-32-chars' || process.env.JWT_SECRET.length < 32) {
    throw new Error('Set JWT_SECRET to a unique random value of at least 32 characters.');
  }
  if (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'true') {
    throw new Error('Set COOKIE_SECURE=true when NODE_ENV=production.');
  }
  if (process.env.NODE_ENV === 'production') {
    let publicUrl;
    try {
      publicUrl = new URL(getBaseUrl());
    } catch {
      throw new Error('Set BASE_URL or deploy on a platform that provides RENDER_EXTERNAL_URL.');
    }
    if (publicUrl.protocol !== 'https:' || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) {
      throw new Error('Set BASE_URL to the HTTPS origin of the production storefront.');
    }
    if (process.env.NODE_ENV === 'production' && process.env.MPESA_CALLBACK_URL) {
      let callbackUrl;
      try {
        callbackUrl = new URL(process.env.MPESA_CALLBACK_URL);
      } catch {
        throw new Error('MPESA_CALLBACK_URL must be a public HTTPS URL.');
      }
      if (callbackUrl.protocol !== 'https:') throw new Error('MPESA_CALLBACK_URL must be a public HTTPS URL.');
    }
  }
  if (process.env.MPESA_ENV && !['sandbox', 'production'].includes(process.env.MPESA_ENV)) {
    throw new Error('MPESA_ENV must be sandbox or production.');
  }
  for (const key of ['SHIPPING_FEE_KES', 'FREE_SHIPPING_THRESHOLD_KES']) {
    if (process.env[key] && (!Number.isFinite(Number(process.env[key])) || Number(process.env[key]) < 0)) {
      throw new Error(`${key} must be a non-negative number.`);
    }
    for (const key of ['STORE_INSTAGRAM_URL', 'STORE_PINTEREST_URL']) {
      if (!process.env[key]) continue;
      let socialUrl;
      try {
        socialUrl = new URL(process.env[key]);
      } catch {
        throw new Error(`${key} must be a valid HTTPS URL.`);
      }
      if (socialUrl.protocol !== 'https:') throw new Error(`${key} must be a valid HTTPS URL.`);
    }
  }
  await connectDatabase();
  configureApp();
  const port = Number(process.env.PORT || 3000);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, resolve);
  });
  console.log(`E-commerce server listening on port ${port}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
