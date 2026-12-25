import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { prisma } from './lib/prisma';
import { AppError } from './lib/http';
import authRoutes from './routes/auth';
import publicRoutes from './routes/public';
import adminRoutes from './routes/admin';

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// FRONTEND_ORIGIN can hold a comma-separated list. RENDER_EXTERNAL_URL is set
// automatically by Render (https://<service>.onrender.com) so the same-origin
// production deployment works without extra configuration.
const allowedOrigins = new Set(
  [process.env.FRONTEND_ORIGIN, process.env.RENDER_EXTERNAL_URL, process.env.APP_URL]
    .flatMap((value) => (value ? value.split(',') : []))
    .map((origin) => origin.trim())
    .filter(Boolean)
);

if (isProd) {
  // Render terminates TLS at its edge proxy; trust exactly one hop so req.ip
  // (used by rate limiting) reflects the real client and secure cookies work.
  app.set('trust proxy', 1);
}

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) return callback(null, true);
      // Local Vite dev server origins are only trusted outside production.
      if (!isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new AppError(403, 'Origin is not allowed by CORS.', 'CORS_BLOCKED'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/api/health', async (_req, res) => {
  let database = 'down';
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = 'up';
  } catch {
    database = 'down';
  }
  res.json({
    ok: database === 'up',
    service: 'HeliData Tech API',
    database,
    demoMode: String(process.env.DEMO_MODE).toLowerCase() === 'true',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);

// Serve the built storefront when available (single-origin production deployment).
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist, { maxAge: isProd ? '1h' : 0 }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use('/api', (_req, _res, next) => {
  next(new AppError(404, 'API endpoint not found.', 'NOT_FOUND'));
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path?.length ? first.path.join('.') : undefined;
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: first?.message || 'Please check the submitted fields.',
        field,
        issues: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: { code: 'DUPLICATE_VALUE', message: 'A unique value is already in use.' } });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested record was not found.' } });
      return;
    }
  }
  console.error('[api] Unhandled error:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side. Please try again.',
    },
  });
});

export { app };
export default app;
