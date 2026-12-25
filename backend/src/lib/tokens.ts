import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Response } from 'express';
import { prisma } from './prisma';

export const REFRESH_COOKIE = 'hd_refresh';

export interface AccessPayload {
  sub: string;
  email: string;
  role: 'ADMIN' | 'CUSTOMER' | string;
  name: string;
  type: 'access';
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  createdAt: Date;
}

const accessSecret = () => process.env.JWT_ACCESS_SECRET || 'helidata-dev-access-secret';
const refreshSecret = () => process.env.JWT_REFRESH_SECRET || 'helidata-dev-refresh-secret';
const accessTtl = () => (process.env.ACCESS_TOKEN_TTL || '15m') as SignOptions['expiresIn'];
const refreshDays = () => Math.max(1, Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7));

export function toSafeUser(user: {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: string;
  createdAt: Date;
}): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone ?? null,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function signAccessToken(user: { id: string; email: string; role: string; name: string }): string {
  const payload: AccessPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    type: 'access',
  };
  return jwt.sign(payload, accessSecret(), {
    expiresIn: accessTtl(),
    issuer: 'helidata-tech',
    audience: 'helidata-web',
  });
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, accessSecret(), {
    issuer: 'helidata-tech',
    audience: 'helidata-web',
  }) as AccessPayload;
  if (!decoded || decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token');
  }
  return decoded;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function refreshExpiry(): Date {
  return new Date(Date.now() + refreshDays() * 24 * 60 * 60 * 1000);
}

export async function issueRefreshToken(userId: string): Promise<string> {
  const token = crypto.randomBytes(48).toString('hex');
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: refreshExpiry(),
    },
  });
  return token;
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth',
    maxAge: refreshDays() * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth',
  });
}

export async function revokeRefreshToken(token: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function readBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

// Refresh secret is reserved for signing a compact session fingerprint that can be
// validated by external API clients without exposing the raw refresh token.
export function sessionFingerprint(userId: string): string {
  return crypto.createHmac('sha256', refreshSecret()).update(userId).digest('hex').slice(0, 16);
}
