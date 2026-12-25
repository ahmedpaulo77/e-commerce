import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { refreshCookie, uniqueEmail } from './helpers';

describe('auth', () => {
  it('registers a customer, returns a safe user and never the password hash', async () => {
    const email = uniqueEmail('register');
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email,
      password: 'Secret123!',
      phone: '+20 100 000 0000',
    });
    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user).toMatchObject({ email, role: 'CUSTOMER' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(refreshCookie(res)).toMatch(/^hd_refresh=/);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it('rejects duplicate emails and wrong credentials', async () => {
    const email = uniqueEmail('dup');
    const payload = { name: 'Dup User', email, password: 'Secret123!' };
    expect((await request(app).post('/api/auth/register').send(payload)).status).toBe(201);

    const dup = await request(app).post('/api/auth/register').send(payload);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');

    const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns a clear field-level validation error', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.issues)).toBe(true);
  });

  it('rotates refresh tokens and revokes every session when a used token is replayed', async () => {
    const email = uniqueEmail('rotate');
    const reg = await request(app).post('/api/auth/register').send({ name: 'Rotate User', email, password: 'Secret123!' });
    const firstCookie = refreshCookie(reg)!;
    expect(firstCookie).toBeTruthy();

    const rotated = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie);
    expect(rotated.status).toBe(200);
    const secondCookie = refreshCookie(rotated)!;
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    // Replaying an already-rotated token is treated as theft...
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_REUSED');

    // ...and invalidates the newer session for that user as well.
    const afterReplay = await request(app).post('/api/auth/refresh').set('Cookie', secondCookie);
    expect(afterReplay.status).toBe(401);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const active = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
    expect(active).toBe(0);
  });

  it('logout revokes the refresh token', async () => {
    const email = uniqueEmail('logout');
    const reg = await request(app).post('/api/auth/register').send({ name: 'Logout User', email, password: 'Secret123!' });
    const cookie = refreshCookie(reg)!;

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(200);
    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });

  it('rejects missing or tampered access tokens', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const tampered = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.real.token');
    expect(tampered.status).toBe(401);
    expect(tampered.body.error.code).toBe('UNAUTHORIZED');
  });

  it('blocks the one-click demo admin login when DEMO_MODE=false', async () => {
    const previous = process.env.DEMO_MODE;
    process.env.DEMO_MODE = 'false';
    try {
      const res = await request(app).post('/api/auth/demo-admin');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('DEMO_DISABLED');
    } finally {
      process.env.DEMO_MODE = previous;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
