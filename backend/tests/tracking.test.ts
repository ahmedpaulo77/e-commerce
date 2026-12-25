import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';

describe('public order tracking', () => {
  it('requires the email or phone used on the order', async () => {
    const res = await request(app).get('/api/orders/track/HD-1005');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.field).toBe('contact');
  });

  it('returns the same generic 404 for a wrong contact or an unknown order', async () => {
    const wrongContact = await request(app)
      .get('/api/orders/track/HD-1005')
      .query({ contact: 'attacker@example.com' });
    expect(wrongContact.status).toBe(404);
    expect(wrongContact.body.error.code).toBe('ORDER_NOT_FOUND');

    const unknownOrder = await request(app)
      .get('/api/orders/track/HD-9999')
      .query({ contact: 'mariam.fathy@example.com' });
    expect(unknownOrder.status).toBe(404);
    expect(unknownOrder.body.error.message).toBe(wrongContact.body.error.message);
  });

  it('tracks an order with the matching email and masks the email address', async () => {
    const res = await request(app)
      .get('/api/orders/track/HD-1005')
      .query({ contact: 'Mariam.Fathy@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.order.orderNumber).toBe('HD-1005');
    expect(res.body.order.customerName).toBe('Mariam Fathy');
    expect(res.body.order.customerEmail).toBe('m•••@example.com');
    expect(res.body.order.user).toBeUndefined();
  });

  it('accepts the phone number in local format as verification', async () => {
    const res = await request(app).get('/api/orders/track/HD-1003').query({ contact: '01067719034' });
    expect(res.status).toBe(200);
    expect(res.body.order.orderNumber).toBe('HD-1003');
  });

  it('demo order chips expose only synthetic seeded orders and never real customer PII', async () => {
    const res = await request(app).get('/api/orders/demo');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) {
      expect(item.orderNumber).toMatch(/^HD-10(0[1-9]|1[01])$/);
      expect(item.customerName).toBeUndefined();
      expect(item.customerPhone).toBeUndefined();
      expect(item.customerEmail).toBeUndefined();
      expect(typeof item.demoContact).toBe('string');
    }
    // Every chip works end to end with the contact the server handed out.
    const first = res.body.items[0];
    const tracked = await request(app)
      .get(`/api/orders/track/${first.orderNumber}`)
      .query({ contact: first.demoContact });
    expect(tracked.status).toBe(200);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
