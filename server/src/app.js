// Builds the Express app: security, parsing, logging, routes and error handling.
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { isDbConnected } from './config/db.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import authRoutes from './routes/authRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import userRoutes from './routes/userRoutes.js';
import { UPLOAD_DIR } from './services/imageStorage.js';
import { AppError } from './utils/AppError.js';

/** Only our own frontend(s) may call the API. Also used by Socket.io (see socket/index.js). */
export function checkOrigin(origin, callback) {
  // No origin = Postman, curl or server-to-server requests
  if (!origin || env.CLIENT_URLS.includes(origin)) return callback(null, true);
  return callback(new AppError(`CORS: ${origin} is not allowed. Add it to CLIENT_URL in server/.env`, 403));
}

export function createApp() {
  const app = express();

  // Render sits behind a proxy: trust it so rate limiting sees the real visitor IP
  app.set('trust proxy', 1);

  // ---------- Security ----------
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // allow the frontend to show /uploads images
  app.use(cors({ origin: checkOrigin, exposedHeaders: ['RateLimit', 'RateLimit-Policy'] }));

  // ---------- Parsing & logging ----------
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  // ---------- Local image files (development only; production uses Cloudinary) ----------
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

  // ---------- API ----------
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', database: isDbConnected() ? 'connected' : 'disconnected', time: new Date().toISOString() });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/conversations', conversationRoutes);

  // ---------- 404 + errors (must be last) ----------
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
