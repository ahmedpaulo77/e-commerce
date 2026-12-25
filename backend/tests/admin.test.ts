import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { adminToken, loginAs } from './helpers';

describe('admin access control and operations', () => {
  it('rejects anonymous and non-admin access to admin APIs', async () => {
    expect((await request(app).get('/api/admin/analytics/stats')).status).toBe(401);

    const customer = await loginAs('demo@helidata.tech', 'Demo1234!');
    const forbidden = await request(app)
      .get('/api/admin/analytics/stats')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('returns dashboard stats for an admin', async () => {
    const token = await adminToken();
    const res = await request(app)
      .get('/api/admin/analytics/stats')
      .query({ days: 30 })
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.hero).toBeDefined();
    expect(Array.isArray(res.body.kpis)).toBe(true);
    expect(Array.isArray(res.body.suggestions)).toBe(true);
  });

  it('supports the one-click demo admin login while DEMO_MODE=true', async () => {
    const res = await request(app).post('/api/auth/demo-admin');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('ADMIN');
    const stats = await request(app)
      .get('/api/admin/analytics/stats')
      .set('Authorization', `Bearer ${res.body.accessToken}`);
    expect(stats.status).toBe(200);
  });

  it('guards destructive product deletes while DEMO_MODE=true', async () => {
    const token = await adminToken();
    const product = await prisma.product.findFirstOrThrow();

    const res = await request(app)
      .delete(`/api/admin/products/${product.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('DEMO_MODE_GUARDED');
    expect(await prisma.product.findUnique({ where: { id: product.id } })).not.toBeNull();
  });

  it('restores stock when an order is cancelled and re-reserves it when reopened', async () => {
    const token = await adminToken();
    const variant = await prisma.productVariant.findUniqueOrThrow({ where: { sku: 'HD-APX-BLK' } });
    await prisma.productVariant.update({ where: { id: variant.id }, data: { stock: 6 } });

    const created = await request(app).post('/api/orders').send({
      customerName: 'Status Tester',
      customerEmail: 'status.tester@example.com',
      customerPhone: '+20 100 123 4567',
      addressLine: '10 Test Street, Building 4',
      city: 'Cairo',
      paymentMethod: 'COD',
      items: [{ variantId: variant.id, quantity: 2 }],
    });
    expect(created.status).toBe(201);
    const orderId = created.body.order.id as string;
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(4);

    const cancelled = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CANCELLED', note: 'Test cancellation' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.order.status).toBe('CANCELLED');
    expect(cancelled.body.order.statusHistory.at(-1).status).toBe('CANCELLED');
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(6);

    const reopened = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'PROCESSING' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.order.status).toBe('PROCESSING');
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(4);

    const invalid = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'NOT_A_STATUS' });
    expect(invalid.status).toBe(400);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
