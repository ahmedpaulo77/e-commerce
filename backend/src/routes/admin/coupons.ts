import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler } from '../../lib/http';
import { assertDeleteAllowed } from '../../middleware/demoGuard';

const router = Router();

const couponSchema = z.object({
  code: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_-]+$/, 'Code can only contain letters and numbers.'),
  descriptionEn: z.string().trim().min(2).max(140),
  descriptionAr: z.string().trim().min(2).max(160),
  type: z.enum(['PERCENT', 'FIXED']),
  value: z.coerce.number().positive('Discount value must be greater than zero.'),
  minOrderAmount: z.coerce.number().min(0).default(0),
  maxDiscount: z.coerce.number().min(0).optional().nullable(),
  usageLimit: z.coerce.number().int().min(1).optional().nullable(),
  isActive: z.boolean().default(true),
  expiresAt: z.coerce.date(),
});

const couponUpdateSchema = couponSchema.partial();

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const items = await prisma.coupon.findMany({ orderBy: [{ isActive: 'desc' }, { expiresAt: 'asc' }] });
    res.json({ items });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = couponSchema.parse(req.body);
    if (input.type === 'PERCENT' && input.value > 100) {
      throw new AppError(400, 'Percentage discounts cannot exceed 100%.', 'INVALID_COUPON');
    }
    const code = input.code.toUpperCase();
    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) throw new AppError(409, `Coupon ${code} already exists.`, 'COUPON_EXISTS');
    const coupon = await prisma.coupon.create({
      data: {
        ...input,
        code,
        maxDiscount: input.maxDiscount && input.maxDiscount > 0 ? input.maxDiscount : null,
        usageLimit: input.usageLimit || null,
      },
    });
    await prisma.activityLog.create({
      data: {
        type: 'COUPON',
        messageEn: `Coupon ${coupon.code} created (${coupon.type === 'PERCENT' ? `${coupon.value}%` : `$${coupon.value}`} off)`,
        messageAr: `تم إنشاء الكوبون ${coupon.code} (خصم ${coupon.type === 'PERCENT' ? `${coupon.value}%` : `$${coupon.value}`})`,
        actor: req.auth!.name,
      },
    });
    res.status(201).json({ coupon });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = couponUpdateSchema.parse(req.body);
    const existing = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Coupon not found.', 'COUPON_NOT_FOUND');
    const code = input.code ? input.code.toUpperCase() : existing.code;
    if (code !== existing.code) {
      const taken = await prisma.coupon.findUnique({ where: { code } });
      if (taken) throw new AppError(409, `Coupon ${code} already exists.`, 'COUPON_EXISTS');
    }
    if (input.type === 'PERCENT' && input.value !== undefined && input.value > 100) {
      throw new AppError(400, 'Percentage discounts cannot exceed 100%.', 'INVALID_COUPON');
    }
    const coupon = await prisma.coupon.update({
      where: { id: existing.id },
      data: {
        ...input,
        code,
        ...(input.maxDiscount !== undefined ? { maxDiscount: input.maxDiscount || null } : {}),
        ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit || null } : {}),
      },
    });
    await prisma.activityLog.create({
      data: {
        type: 'COUPON',
        messageEn: `Coupon ${coupon.code} updated — ${coupon.isActive ? 'active' : 'paused'}`,
        messageAr: `تم تحديث الكوبون ${coupon.code} — ${coupon.isActive ? 'نشط' : 'متوقف'}`,
        actor: req.auth!.name,
      },
    });
    res.json({ coupon });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    assertDeleteAllowed('Coupon');
    const existing = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Coupon not found.', 'COUPON_NOT_FOUND');
    await prisma.coupon.delete({ where: { id: existing.id } });
    await prisma.activityLog.create({
      data: {
        type: 'COUPON',
        messageEn: `Coupon ${existing.code} deleted`,
        messageAr: `تم حذف الكوبون ${existing.code}`,
        actor: req.auth!.name,
      },
    });
    res.json({ ok: true });
  })
);

export default router;
