import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';

describe('rate limiting', () => {
  it('throttles repeated login attempts with a 429 RATE_LIMITED response', async () => {
    const previous = process.env.RATE_LIMIT_DISABLED;
    // Limiters are skipped during the other tests; switch them on for this one.
    process.env.RATE_LIMIT_DISABLED = 'false';
    try {
      let limited: request.Response | null = null;
      for (let attempt = 0; attempt < 25 && !limited; attempt += 1) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: 'nobody@example.com', password: 'wrong-password' });
        if (res.status === 429) limited = res;
      }
      expect(limited).not.toBeNull();
      expect(limited!.body.error.code).toBe('RATE_LIMITED');
      expect(limited!.headers['ratelimit']).toBeDefined();
    } finally {
      if (previous === undefined) delete process.env.RATE_LIMIT_DISABLED;
      else process.env.RATE_LIMIT_DISABLED = previous;
    }
  });

  it('throttles repeated order-tracking guesses', async () => {
    const previous = process.env.RATE_LIMIT_DISABLED;
    process.env.RATE_LIMIT_DISABLED = 'false';
    try {
      let limited = false;
      for (let attempt = 0; attempt < 35 && !limited; attempt += 1) {
        const res = await request(app)
          .get(`/api/orders/track/HD-10${String(attempt).padStart(2, '0')}`)
          .query({ contact: 'guess@example.com' });
        if (res.status === 429) limited = true;
      }
      expect(limited).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.RATE_LIMIT_DISABLED;
      else process.env.RATE_LIMIT_DISABLED = previous;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
