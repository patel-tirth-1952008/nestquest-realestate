import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import mongoose from 'mongoose';
import config from './config.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { LOCAL_UPLOAD_DIR, storageProvider } from './lib/storage.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import propertyRoutes from './routes/properties.js';
import appointmentRoutes from './routes/appointments.js';
import aiRoutes from './routes/ai.js';
import seoRoutes from './routes/seo.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('etag', 'strong');

  // Security headers. This is a JSON API, so the CSP can deny everything.
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
      strictTransportSecurity: config.isProd ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
    }),
  );

  // CORS allow-list: only the configured frontend origin(s) may call the API from a browser.
  const allowed = new Set(config.frontendUrls);
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowed.has(origin)) return cb(null, true); // no Origin = curl / server-to-server / same-origin
        cb(new Error('CORS_NOT_ALLOWED'));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Firecrawl-Key', 'X-Anthropic-Key'],
      exposedHeaders: ['RateLimit', 'RateLimit-Policy', 'Retry-After'],
      maxAge: 86400,
    }),
  );

  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  if (!config.isProd && !config.isTest) {
    app.use((req, res, next) => {
      const t = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - t}ms`));
      next();
    });
  }

  app.get('/', (_req, res) => res.json({ name: 'NestQuest API', docs: '/api/health', site: config.siteUrl }));
  app.get('/api/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
    res.status(db === 'up' ? 200 : 503).set('Cache-Control', 'no-store').json({ status: db === 'up' ? 'ok' : 'degraded', db, storage: storageProvider(), aiHub: config.ai.enabled, uptime: Math.round(process.uptime()) });
  });
  app.get('/api/config', (_req, res) => res.set('Cache-Control', 'public, max-age=300').json({ aiHub: config.ai.enabled, maxImages: config.maxImagesPerProperty, maxImageMb: config.maxImageBytes / 1024 / 1024 }));

  app.use(seoRoutes);

  // Local-disk images (development only; production uses the ImageKit CDN).
  if (storageProvider() === 'local') {
    app.use(
      '/uploads',
      (_req, res, next) => {
        res.set('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      },
      express.static(path.resolve(LOCAL_UPLOAD_DIR), { maxAge: '7d', immutable: true, index: false }),
    );
  }

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/properties', propertyRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/ai', aiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
