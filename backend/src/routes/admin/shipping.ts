import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler } from '../../lib/http';
import { assertDeleteAllowed } from '../../middleware/demoGuard';

const router = Router();

const zoneSchema = z.object({
  cityEn: z.string().trim().min(2).max(60),
  cityAr: z.string().trim().min(2).max(60),
  regionEn: z.string().trim().min(2).max(80),
  regionAr: z.string().trim().min(2).max(80),
  fee: z.coerce.number().min(0).max(100000),
  freeAbove: z.coerce.number().min(0).max(1000000).optional().nullable(),
  etaDays: z.string().trim().min(2).max(40),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const items = await prisma.shippingZone.findMany({
      orderBy: [{ sortOrder: 'asc' }, { cityEn: 'asc' }],
      include: { _count: { select: { orders: true } } },
    });
    res.json({ items });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = zoneSchema.parse(req.body);
    const duplicate = await prisma.shippingZone.findFirst({ where: { cityEn: input.cityEn } });
    if (duplicate) throw new AppError(409, `A shipping zone for ${input.cityEn} already exists.`, 'ZONE_EXISTS');
    const zone = await prisma.shippingZone.create({
      data: { ...input, freeAbove: input.freeAbove && input.freeAbove > 0 ? input.freeAbove : null },
    });
    await prisma.activityLog.create({
      data: {
        type: 'SYSTEM',
        messageEn: `Shipping zone ${zone.cityEn} added — $${zone.fee.toFixed(2)} delivery`,
        messageAr: `تمت إضافة منطقة الشحن ${zone.cityAr} — التوصيل $${zone.fee.toFixed(2)}`,
        actor: req.auth!.name,
      },
    });
    res.status(201).json({ zone });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = zoneSchema.partial().parse(req.body);
    const existing = await prisma.shippingZone.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Shipping zone not found.', 'ZONE_NOT_FOUND');
    if (input.cityEn) {
      const duplicate = await prisma.shippingZone.findFirst({
        where: { cityEn: input.cityEn, NOT: { id: existing.id } },
      });
      if (duplicate) throw new AppError(409, `A shipping zone for ${input.cityEn} already exists.`, 'ZONE_EXISTS');
    }
    const zone = await prisma.shippingZone.update({
      where: { id: existing.id },
      data: {
        ...input,
        ...(input.freeAbove !== undefined ? { freeAbove: input.freeAbove || null } : {}),
      },
    });
    await prisma.activityLog.create({
      data: {
        type: 'SYSTEM',
        messageEn: `Shipping zone ${zone.cityEn} updated — $${zone.fee.toFixed(2)} delivery`,
        messageAr: `تم تحديث منطقة الشحن ${zone.cityAr} — التوصيل $${zone.fee.toFixed(2)}`,
        actor: req.auth!.name,
      },
    });
    res.json({ zone });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    assertDeleteAllowed('Shipping zone');
    const existing = await prisma.shippingZone.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Shipping zone not found.', 'ZONE_NOT_FOUND');
    await prisma.shippingZone.delete({ where: { id: existing.id } });
    await prisma.activityLog.create({
      data: {
        type: 'SYSTEM',
        messageEn: `Shipping zone ${existing.cityEn} deleted`,
        messageAr: `تم حذف منطقة الشحن ${existing.cityAr}`,
        actor: req.auth!.name,
      },
    });
    res.json({ ok: true });
  })
);

export default router;
