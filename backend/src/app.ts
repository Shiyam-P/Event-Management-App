import path from 'path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env, isProd } from './config/env';
import { prisma } from './lib/prisma';
import { errorHandler, notFoundHandler } from './middleware/error';
import authRoutes from './modules/auth/auth.routes';
import userRoutes, { uploadRouter } from './modules/users/users.routes';
import catalogRoutes from './modules/catalog/catalog.routes';
import vendorRoutes from './modules/vendor/vendor.routes';
import eventRoutes from './modules/events/events.routes';
import quotationRoutes from './modules/quotations/quotations.routes';
import coordinatorRoutes from './modules/coordinator/coordinator.routes';
import bookingRoutes from './modules/bookings/bookings.routes';
import engagementRoutes from './modules/engagement/engagement.routes';
import adminRoutes from './modules/admin/admin.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  if (!isProd) app.use(morgan('dev'));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: isProd ? 300 : 2000,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down and try again shortly.' } },
    }),
  );

  app.use('/uploads', express.static(path.resolve(process.cwd(), env.UPLOAD_DIR), { maxAge: '7d', index: false }));

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Public + auth
  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);

  // Authenticated
  app.use('/api/users', userRoutes);
  app.use('/api/uploads', uploadRouter);
  app.use('/api/vendor', vendorRoutes);
  app.use('/api/coordinator', coordinatorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', eventRoutes);
  app.use('/api', quotationRoutes);
  app.use('/api', bookingRoutes);
  app.use('/api', engagementRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
