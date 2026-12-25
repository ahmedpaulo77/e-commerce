import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AppError, asyncHandler, round2 } from '../lib/http';
import {
  couponPublic,
  evaluateCoupon,
  mapProduct,
  productInclude,
  type MappedProduct,
} from '../services/catalog';
import { createOrder, decorateOrder, orderCreateSchema, orderInclude } from '../services/orders';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { isDemoMode } from '../middleware/demoGuard';
import { couponLimiter, orderLimiter, trackLimiter } from '../middleware/rateLimit';

const router = Router();

router.get('/config', (_req, res) => {
  res.json({
    storeName: 'HeliData Tech',
    currency: 'USD',
    demoMode: isDemoMode(),
    country: 'EG',
  });
});

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { products: true } },
      },
    });
    res.json({ items: categories });
  })
);

const productQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z
    .enum(['featured', 'price_asc', 'price_desc', 'rating', 'newest', 'best_selling'])
    .default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

const SORTERS: Record<string, (a: MappedProduct, b: MappedProduct) => number> = {
  featured: (a, b) =>
    Number(b.isFeatured) - Number(a.isFeatured) ||
    Number(b.isBestSeller) - Number(a.isBestSeller) ||
    b.rating - a.rating,
  price_asc: (a, b) => a.priceMin - b.priceMin,
  price_desc: (a, b) => b.priceMax - a.priceMax,
  rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
  newest: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
  best_selling: (a, b) => b.totalSold - a.totalSold,
};

router.get(
  '/products/meta',
  asyncHandler(async (_req, res) => {
    const [brandRows, priceAgg, count] = await Promise.all([
      prisma.product.findMany({ distinct: ['brand'], select: { brand: true }, orderBy: { brand: 'asc' } }),
      prisma.productVariant.aggregate({ _min: { price: true }, _max: { price: true } }),
      prisma.product.count(),
    ]);
    res.json({
      brands: brandRows.map((b) => b.brand),
      priceMin: Math.floor(priceAgg._min.price ?? 0),
      priceMax: Math.ceil(priceAgg._max.price ?? 0),
      totalProducts: count,
    });
  })
);

router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const query = productQuerySchema.parse(req.query);
    const where: Prisma.ProductWhereInput = {};

    if (query.search) {
      const q = query.search;
      where.OR = [
        { nameEn: { contains: q } },
        { nameAr: { contains: q } },
        { brand: { contains: q } },
        { descriptionEn: { contains: q } },
        { descriptionAr: { contains: q } },
        { category: { nameEn: { contains: q } } },
        { category: { nameAr: { contains: q } } },
        { variants: { some: { sku: { contains: q } } } },
      ];
    }
    if (query.category) {
      const slugs = query.category.split(',').map((s) => s.trim()).filter(Boolean);
      if (slugs.length) where.category = { slug: { in: slugs } };
    }
    if (query.brand) {
      const brands = query.brand.split(',').map((s) => s.trim()).filter(Boolean);
      if (brands.length) where.brand = { in: brands };
    }
    if (query.inStock === 'true') where.variants = { some: { stock: { gt: 0 } } };
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.variants = {
        ...(typeof where.variants === 'object' && !Array.isArray(where.variants) ? where.variants : {}),
        some: {
          stock: query.inStock === 'true' ? { gt: 0 } : undefined,
          price: {
            ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
            ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
          },
        },
      };
    }

    const rows = await prisma.product.findMany({ where, include: productInclude });
    const sorted = rows.map(mapProduct).sort(SORTERS[query.sort] || SORTERS.featured);

    const total = sorted.length;
    const pages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, pages);
    const items = sorted.slice((page - 1) * query.limit, page * query.limit);

    res.json({ items, total, page, limit: query.limit, pages });
  })
);

router.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const raw = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      include: productInclude,
    });
    if (!raw) throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
    const product = mapProduct(raw);
    const relatedRows = await prisma.product.findMany({
      where: { categoryId: raw.categoryId, id: { not: raw.id } },
      include: productInclude,
      take: 4,
    });
    const related = relatedRows.map(mapProduct);
    res.json({ product, related });
  })
);

router.get(
  '/shipping-zones',
  asyncHandler(async (_req, res) => {
    const zones = await prisma.shippingZone.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { fee: 'asc' }],
    });
    res.json({ items: zones });
  })
);

const couponValidateSchema = z.object({
  code: z.string().trim().min(2, 'Enter a coupon code.').max(32),
  subtotal: z.number().min(0),
});

router.post(
  '/coupons/validate',
  couponLimiter,
  asyncHandler(async (req, res) => {
    const input = couponValidateSchema.parse(req.body);
    const coupon = await prisma.coupon.findUnique({ where: { code: input.code.toUpperCase() } });
    const evaluation = evaluateCoupon(coupon, input.subtotal);
    if (!evaluation.valid) {
      throw new AppError(400, evaluation.message || 'This coupon could not be applied.', `COUPON_${evaluation.reason || 'INVALID'}`);
    }
    res.json({
      valid: true,
      coupon: couponPublic(evaluation.coupon!, input.subtotal, evaluation.discount),
      discount: evaluation.discount,
    });
  })
);

router.post(
  '/orders',
  orderLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const input = orderCreateSchema.parse(req.body);
    const order = await createOrder(input, req.auth?.sub ?? null);
    res.status(201).json({ order });
  })
);

// Synthetic seeded demo orders only (never real customer orders), together with
// the fake email needed to verify tracking on the public demo.
const DEMO_ORDER_CONTACTS: Record<string, string> = {
  'HD-1001': 'demo@helidata.tech',
  'HD-1002': 'sara.elmasry@example.com',
  'HD-1003': 'nour.adel@example.com',
  'HD-1004': 'faisal.harbi@example.com',
  'HD-1005': 'mariam.fathy@example.com',
  'HD-1006': 'layla.q@example.com',
  'HD-1007': 'karim.mostafa@example.com',
  'HD-1008': 'hana.saleh@example.com',
  'HD-1009': 'yousef.otaibi@example.com',
  'HD-1010': 'salma.nabil@example.com',
  'HD-1011': 'tarek.zaki@example.com',
};

const digitsOnly = (value: string) => value.replace(/\D/g, '');

function contactMatchesOrder(contact: string, order: { customerEmail: string; customerPhone: string }): boolean {
  const normalized = contact.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === order.customerEmail.trim().toLowerCase()) return true;
  // Also accept the phone number (matched on the last 8 digits so local formats work).
  const given = digitsOnly(normalized);
  const onOrder = digitsOnly(order.customerPhone);
  return given.length >= 8 && onOrder.length >= 8 && given.slice(-8) === onOrder.slice(-8);
}

router.get(
  '/orders/demo',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({
      where: { orderNumber: { in: Object.keys(DEMO_ORDER_CONTACTS) } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { orderNumber: true, status: true, city: true, createdAt: true },
    });
    res.json({
      items: orders.map((order) => ({ ...order, demoContact: DEMO_ORDER_CONTACTS[order.orderNumber] })),
    });
  })
);

const trackQuerySchema = z.object({
  contact: z.string().trim().min(3, 'Enter the email or phone used on this order.').max(120),
});

router.get(
  '/orders/track/:orderNumber',
  trackLimiter,
  asyncHandler(async (req, res) => {
    const number = req.params.orderNumber.trim().toUpperCase();
    const query = trackQuerySchema.parse(req.query);
    const order = await prisma.order.findUnique({
      where: { orderNumber: number },
      include: orderInclude,
    });
    // The same 404 is returned for a wrong order number and a wrong contact so that
    // order numbers (and the personal data behind them) cannot be enumerated.
    if (!order || !contactMatchesOrder(query.contact, order)) {
      throw new AppError(404, 'No order was found with that number and contact details.', 'ORDER_NOT_FOUND');
    }
    const decorated = decorateOrder(order);
    res.json({
      order: {
        ...decorated,
        user: undefined,
        zone: decorated.zone
          ? {
              cityEn: decorated.zone.cityEn,
              cityAr: decorated.zone.cityAr,
              regionEn: decorated.zone.regionEn,
              regionAr: decorated.zone.regionAr,
              etaDays: decorated.zone.etaDays,
            }
          : null,
        customerEmail: decorated.customerEmail.replace(/^(.).*(@.*)$/, '$1•••$2'),
      },
    });
  })
);

router.get(
  '/orders/my',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await prisma.order.findMany({
      where: { userId: req.auth!.sub },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items: orders.map(decorateOrder) });
  })
);

// Helpful shipping estimate without creating an order.
router.get(
  '/shipping/estimate',
  asyncHandler(async (req, res) => {
    const subtotal = Math.max(0, Number(req.query.subtotal) || 0);
    const zones = await prisma.shippingZone.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({
      items: zones.map((zone) => ({
        id: zone.id,
        cityEn: zone.cityEn,
        cityAr: zone.cityAr,
        fee: zone.freeAbove !== null && subtotal >= zone.freeAbove ? 0 : zone.fee,
        baseFee: zone.fee,
        freeAbove: zone.freeAbove,
        etaDays: zone.etaDays,
      })),
    });
  })
);

export default router;
