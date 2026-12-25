import { afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { uniqueEmail } from './helpers';

async function variantBySku(sku: string) {
  return prisma.productVariant.findUniqueOrThrow({ where: { sku }, include: { product: true } });
}

function orderPayload(variantId: string, email: string, overrides: Record<string, unknown> = {}) {
  return {
    customerName: 'Test Buyer',
    customerEmail: email,
    customerPhone: '+20 100 123 4567',
    addressLine: '10 Test Street, Building 4',
    city: 'Cairo',
    paymentMethod: 'COD',
    items: [{ variantId, quantity: 1 }],
    ...overrides,
  };
}

describe('catalog, coupons and checkout', () => {
  it('serves the paginated catalog', async () => {
    const res = await request(app).get('/api/products').query({ limit: 5, page: 1 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(5);
    expect(res.body.total).toBeGreaterThan(5);
    expect(res.body.pages).toBeGreaterThan(1);
  });

  it('validates coupons and reports why an invalid coupon was rejected', async () => {
    const ok = await request(app).post('/api/coupons/validate').send({ code: 'welcome10', subtotal: 100 });
    expect(ok.status).toBe(200);
    expect(ok.body.discount).toBe(10);

    const expired = await request(app).post('/api/coupons/validate').send({ code: 'AUDIO20', subtotal: 200 });
    expect(expired.status).toBe(400);
    expect(expired.body.error.code).toBe('COUPON_EXPIRED');
  });

  it('creates an order and atomically decrements stock', async () => {
    const variant = await variantBySku('HD-APX-BLK');
    await prisma.productVariant.update({ where: { id: variant.id }, data: { stock: 5, soldCount: 10 } });

    const res = await request(app)
      .post('/api/orders')
      .send(orderPayload(variant.id, 'buyer@example.com', { items: [{ variantId: variant.id, quantity: 2 }] }));

    expect(res.status).toBe(201);
    const subtotal = Math.round(variant.price * 2 * 100) / 100;
    const shipping = subtotal >= 120 ? 0 : 4; // Cairo zone: $4, free above $120.
    expect(res.body.order.subtotal).toBe(subtotal);
    expect(res.body.order.shippingFee).toBe(shipping);
    expect(res.body.order.total).toBeCloseTo(subtotal + shipping, 2);
    expect(res.body.order.status).toBe('NEW');

    const after = await variantBySku('HD-APX-BLK');
    expect(after.stock).toBe(3);
    expect(after.soldCount).toBe(12);
  });

  it('rolls the whole checkout back when there is not enough stock', async () => {
    const variant = await variantBySku('HD-APX-BLK');
    const beforeOrders = await prisma.order.count();
    const email = uniqueEmail('oversell');

    const res = await request(app)
      .post('/api/orders')
      .send(orderPayload(variant.id, email, { items: [{ variantId: variant.id, quantity: 4 }] }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await variantBySku('HD-APX-BLK')).stock).toBe(3);
    expect(await prisma.order.count()).toBe(beforeOrders);
  });

  it('never lets a limited coupon exceed its usage limit', async () => {
    const variant = await variantBySku('HD-APX-SGE');
    await prisma.productVariant.update({ where: { id: variant.id }, data: { stock: 10 } });
    const code = `LIMITED${Date.now().toString().slice(-5)}`;
    await prisma.coupon.create({
      data: {
        code,
        descriptionEn: 'Test limited coupon',
        descriptionAr: 'كوبون تجريبي محدود',
        type: 'PERCENT',
        value: 10,
        minOrderAmount: 0,
        maxDiscount: null,
        usageLimit: 1,
        usedCount: 0,
        isActive: true,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    const first = await request(app)
      .post('/api/orders')
      .send(orderPayload(variant.id, 'coupon1@example.com', { couponCode: code }));
    expect(first.status).toBe(201);
    expect(first.body.order.discountAmount).toBeGreaterThan(0);
    expect((await prisma.coupon.findUniqueOrThrow({ where: { code } })).usedCount).toBe(1);

    const second = await request(app)
      .post('/api/orders')
      .send(orderPayload(variant.id, 'coupon2@example.com', { couponCode: code }));
    expect(second.status).toBe(400);
    expect(second.body.error.code).toBe('COUPON_EXHAUSTED');
    expect(await prisma.order.count({ where: { customerEmail: 'coupon2@example.com' } })).toBe(0);
    expect((await variantBySku('HD-APX-SGE')).stock).toBe(9);
  });

  it('rejects unknown variants and unsupported cities', async () => {
    const variant = await variantBySku('HD-APX-BLK');
    const unknown = await request(app)
      .post('/api/orders')
      .send(orderPayload('variant-does-not-exist', 'ghost@example.com'));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('VARIANT_UNAVAILABLE');

    const city = await request(app)
      .post('/api/orders')
      .send(orderPayload(variant.id, 'city@example.com', { city: 'Atlantis', zoneId: null }));
    expect(city.status).toBe(400);
    expect(city.body.error.code).toBe('ZONE_UNAVAILABLE');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
