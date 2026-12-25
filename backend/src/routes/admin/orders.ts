import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler } from '../../lib/http';
import { ORDER_STATUSES, decorateOrder, orderInclude, updateOrderStatus } from '../../services/orders';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim().toUpperCase();
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.OrderWhereInput = {};
    if (status && status !== 'ALL' && (ORDER_STATUSES as readonly string[]).includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { orderNumber: { contains: search } },
        { customerName: { contains: search } },
        { customerEmail: { contains: search } },
        { customerPhone: { contains: search } },
        { city: { contains: search } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: true, zone: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    res.json({
      items: rows.map((order) => ({
        ...order,
        statusHistory: JSON.parse(order.statusHistoryJson || '[]'),
        itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
      })),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      statuses: ORDER_STATUSES,
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: orderInclude });
    if (!order) throw new AppError(404, 'Order not found.', 'ORDER_NOT_FOUND');
    res.json({ order: decorateOrder(order) });
  })
);

const statusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(300).optional().nullable(),
});

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const input = statusSchema.parse(req.body);
    const order = await updateOrderStatus(req.params.id, input.status, input.note, req.auth!.name);
    res.json({ order });
  })
);

export default router;
