import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';

function disabledForTests(): boolean {
  if (process.env.RATE_LIMIT_DISABLED === 'true') return true;
  // Tests are exempt unless a test explicitly re-enables limiters.
  return process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_DISABLED !== 'false';
}

function limiter(windowMs: number, limit: number): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => disabledForTests(),
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please wait a moment and try again.',
        },
      });
    },
  });
}

const MINUTE = 60 * 1000;

/** Sign-in / registration / refresh / demo-admin. */
export const authLimiter = limiter(15 * MINUTE, 20);
/** One-click demo admin login: tighter to stop scripted abuse of the public demo. */
export const demoAdminLimiter = limiter(15 * MINUTE, 10);
/** Public order tracking + coupon validation (anti-enumeration / brute force). */
export const trackLimiter = limiter(10 * MINUTE, 25);
export const couponLimiter = limiter(10 * MINUTE, 30);
/** Checkout creation. */
export const orderLimiter = limiter(10 * MINUTE, 20);
