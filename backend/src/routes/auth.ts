import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AppError, asyncHandler } from '../lib/http';
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  hashToken,
  issueRefreshToken,
  revokeRefreshToken,
  setRefreshCookie,
  signAccessToken,
  toSafeUser,
} from '../lib/tokens';
import { requireAuth } from '../middleware/auth';
import { isDemoMode } from '../middleware/demoGuard';
import { authLimiter, demoAdminLimiter } from '../middleware/rateLimit';

const router = Router();

const credentialsSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
});

async function issueSession(
  res: Parameters<typeof setRefreshCookie>[0],
  user: { id: string; email: string; role: string; name: string; phone?: string | null; createdAt: Date }
) {
  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user.id);
  setRefreshCookie(res, refreshToken);
  return { accessToken, user: toSafeUser(user) };
}

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new AppError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');

    const passwordHash = await bcrypt.hash(input.password, 11);
    const user = await prisma.user.create({
      data: {
        email,
        name: input.name,
        phone: input.phone || null,
        passwordHash,
        role: 'CUSTOMER',
      },
    });
    const session = await issueSession(res, user);
    res.status(201).json(session);
  })
);

router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = credentialsSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user) throw new AppError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) throw new AppError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
    const session = await issueSession(res, user);
    res.json(session);
  })
);

router.post(
  '/demo-admin',
  demoAdminLimiter,
  asyncHandler(async (_req, res) => {
    if (!isDemoMode()) {
      throw new AppError(403, 'Demo login is only available when DEMO_MODE=true.', 'DEMO_DISABLED');
    }
    let admin = await prisma.user.findUnique({ where: { email: 'admin@helidata.tech' } });
    if (!admin) {
      const passwordHash = await bcrypt.hash('Admin123!', 11);
      admin = await prisma.user.create({
        data: {
          email: 'admin@helidata.tech',
          name: 'Layla Mansour',
          passwordHash,
          role: 'ADMIN',
        },
      });
    }
    if (admin.role !== 'ADMIN') {
      admin = await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    }
    const session = await issueSession(res, admin);
    res.json({ ...session, demoMode: true });
  })
);

router.post(
  '/refresh',
  authLimiter,
  asyncHandler(async (req, res) => {
    const token: string | undefined = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
    if (!token) throw new AppError(401, 'Refresh session missing.', 'REFRESH_MISSING');

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!stored) {
      clearRefreshCookie(res);
      throw new AppError(401, 'Refresh session has expired. Please sign in again.', 'REFRESH_EXPIRED');
    }

    if (stored.revokedAt) {
      // A rotated token was replayed: assume theft and revoke every active session for this user.
      await prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearRefreshCookie(res);
      throw new AppError(401, 'Session is no longer valid. Please sign in again.', 'REFRESH_REUSED');
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      throw new AppError(401, 'Refresh session has expired. Please sign in again.', 'REFRESH_EXPIRED');
    }

    // Rotate refresh tokens on every use. The conditional update makes consumption
    // atomic, so two concurrent refreshes with the same token cannot both succeed.
    const consumed = await prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (consumed.count !== 1) {
      await prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearRefreshCookie(res);
      throw new AppError(401, 'Session is no longer valid. Please sign in again.', 'REFRESH_REUSED');
    }
    const session = await issueSession(res, stored.user);
    res.json(session);
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token: string | undefined = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
    if (token) await revokeRefreshToken(token);
    clearRefreshCookie(res);
    res.json({ ok: true });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
    if (!user) throw new AppError(404, 'Account not found.', 'USER_NOT_FOUND');
    res.json({ user: toSafeUser(user) });
  })
);

export default router;
