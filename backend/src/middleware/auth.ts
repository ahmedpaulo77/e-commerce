import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/http';
import { readBearerToken, verifyAccessToken } from '../lib/tokens';

function attachAuth(req: Request): void {
  const token = readBearerToken(req.headers.authorization);
  if (!token) return;
  try {
    req.auth = verifyAccessToken(token);
  } catch {
    req.auth = undefined;
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  attachAuth(req);
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  attachAuth(req);
  if (!req.auth) {
    next(new AppError(401, 'Authentication required. Please sign in again.', 'UNAUTHORIZED'));
    return;
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError(401, 'Authentication required. Please sign in again.', 'UNAUTHORIZED'));
    return;
  }
  if (req.auth.role !== 'ADMIN') {
    next(new AppError(403, 'Merchant administrator access is required.', 'FORBIDDEN'));
    return;
  }
  next();
}
