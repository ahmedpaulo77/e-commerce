import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AppError, localDateKey, parseJson, round2 } from '../lib/http';
import { evaluateCoupon } from './catalog';

export const ORDER_STATUSES = ['NEW', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const PAYMENT_METHODS = ['COD', 'BANK_TRANSFER', 'INSTAPAY'] as const;

export const orderCreateSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Full name is required.').max(90),
    customerEmail: z.string().trim().email('Enter a valid email address.'),
    customerPhone: z.string().trim().min(7, 'Enter a valid phone number.').max(30),
    addressLine: z.string().trim().min(8, 'Enter a complete delivery address.').max(240),
    city: z.string().trim().min(2, 'Select a delivery city.').max(60),
    zoneId: z.string().trim().optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    paymentReference: z.string().trim().max(80).optional().nullable(),
    couponCode: z.string().trim().max(32).optional().nullable(),
    items: z
      .array(
        z.object({
          variantId: z.string().min(1),
          quantity: z.number().int().min(1).max(20),
        })
      )
      .min(1, 'Your cart is empty.')
      .max(40),
  })
  .superRefine((value, ctx) => {
    if (value.paymentMethod === 'INSTAPAY' && (!value.paymentReference || value.paymentReference.length < 4)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paymentReference'],
        message: 'Enter the InstaPay transfer reference (at least 4 characters).',
      });
    }
  });

export type OrderCreateInput = z.infer<typeof orderCreateSchema>;

export const orderInclude = {
  items: true,
  zone: true,
  user: { select: { id: true, email: true, name: true } },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export interface StatusEvent {
  status: OrderStatus | string;
  at: string;
  note?: string;
  actor?: string;
}

export function decorateOrder(order: OrderWithRelations) {
  return {
    ...order,
    statusHistory: parseJson<StatusEvent[]>(order.statusHistoryJson, []),
  };
}

export async function generateOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const candidate = `HD-${year}-${suffix}`;
    const exists = await tx.order.findUnique({ where: { orderNumber: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `HD-${year}-${Date.now().toString().slice(-6)}`;
}

export async function createOrder(input: OrderCreateInput, userId?: string | null) {
  const merged = new Map<string, number>();
  for (const item of input.items) {
    merged.set(item.variantId, (merged.get(item.variantId) ?? 0) + item.quantity);
  }
  const requested = Array.from(merged.entries()).map(([variantId, quantity]) => ({ variantId, quantity }));
  for (const item of requested) {
    if (item.quantity > 20) {
      throw new AppError(400, 'Maximum quantity per variant is 20 units.', 'QUANTITY_LIMIT');
    }
  }

  const orderId = await prisma.$transaction(async (tx) => {
    const variants = await tx.productVariant.findMany({
      where: { id: { in: requested.map((i) => i.variantId) } },
      include: { product: true },
    });
    if (variants.length !== requested.length) {
      throw new AppError(400, 'One or more cart items are no longer available.', 'VARIANT_UNAVAILABLE');
    }
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    const zones = await tx.shippingZone.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    const selectedZone = input.zoneId
      ? zones.find((z) => z.id === input.zoneId)
      : zones.find((z) => z.cityEn.toLowerCase() === input.city.toLowerCase() || z.cityAr === input.city);
    if (!selectedZone) {
      throw new AppError(400, 'We do not currently deliver to this city. Choose a supported city.', 'ZONE_UNAVAILABLE');
    }

    let subtotal = 0;
    const orderItems: Prisma.OrderItemCreateWithoutOrderInput[] = [];
    for (const item of requested) {
      const variant = variantMap.get(item.variantId)!;
      if (variant.stock <= 0) {
        throw new AppError(
          409,
          `${variant.product.nameEn} (${variant.labelEn}) is out of stock.`,
          'OUT_OF_STOCK'
        );
      }
      if (variant.stock < item.quantity) {
        throw new AppError(
          409,
          `Only ${variant.stock} unit(s) of ${variant.product.nameEn} (${variant.labelEn}) remain in stock.`,
          'INSUFFICIENT_STOCK'
        );
      }
      const lineTotal = round2(variant.price * item.quantity);
      subtotal = round2(subtotal + lineTotal);
      orderItems.push({
        variant: { connect: { id: variant.id } },
        productNameEn: variant.product.nameEn,
        productNameAr: variant.product.nameAr,
        variantLabelEn: variant.labelEn,
        variantLabelAr: variant.labelAr,
        sku: variant.sku,
        unitPrice: variant.price,
        quantity: item.quantity,
        lineTotal,
        imageUrl: variant.product.imageUrl,
      });
    }

    let discountAmount = 0;
    let couponCode: string | null = null;
    if (input.couponCode?.trim()) {
      const normalized = input.couponCode.trim().toUpperCase();
      const coupon = await tx.coupon.findUnique({ where: { code: normalized } });
      const evaluation = evaluateCoupon(coupon, subtotal);
      if (!evaluation.valid) {
        throw new AppError(
          400,
          evaluation.message || 'This coupon could not be applied.',
          `COUPON_${evaluation.reason || 'INVALID'}`
        );
      }
      discountAmount = evaluation.discount;
      couponCode = normalized;
      // Claim one usage atomically: the usage-limit predicate is evaluated by the
      // database at write time, so concurrent checkouts cannot exceed usageLimit.
      if (coupon!.usageLimit !== null) {
        const claimed = await tx.coupon.updateMany({
          where: { id: coupon!.id, usedCount: { lt: prisma.coupon.fields.usageLimit } },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count !== 1) {
          throw new AppError(400, 'This coupon has reached its usage limit.', 'COUPON_EXHAUSTED');
        }
      } else {
        await tx.coupon.update({ where: { id: coupon!.id }, data: { usedCount: { increment: 1 } } });
      }
    }

    const shippingFee =
      selectedZone.freeAbove !== null && subtotal >= selectedZone.freeAbove ? 0 : selectedZone.fee;
    const total = round2(Math.max(0, subtotal - discountAmount + shippingFee));
    const now = new Date();
    const orderNumber = await generateOrderNumber(tx);

    // Atomic stock protection: the stock predicate is evaluated by the database
    // at write time, so concurrent checkouts can never drive stock below zero.
    for (const item of requested) {
      const updated = await tx.productVariant.updateMany({
        where: { id: item.variantId, stock: { gte: item.quantity } },
        data: { stock: { decrement: item.quantity }, soldCount: { increment: item.quantity } },
      });
      if (updated.count !== 1) {
        const variant = variantMap.get(item.variantId)!;
        throw new AppError(
          409,
          `${variant.product.nameEn} (${variant.labelEn}) just ran out of stock. Please update your cart.`,
          'INSUFFICIENT_STOCK'
        );
      }
    }

    const history: StatusEvent[] = [
      { status: 'NEW', at: now.toISOString(), note: 'Order placed and awaiting confirmation', actor: 'storefront' },
    ];

    const order = await tx.order.create({
      data: {
        orderNumber,
        userId: userId || null,
        customerName: input.customerName,
        customerEmail: input.customerEmail.toLowerCase(),
        customerPhone: input.customerPhone,
        addressLine: input.addressLine,
        city: selectedZone.cityEn,
        zoneId: selectedZone.id,
        shippingFee,
        subtotal,
        discountAmount,
        couponCode,
        total,
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentMethod === 'COD' ? null : input.paymentReference || null,
        status: 'NEW',
        notes: input.notes || null,
        statusHistoryJson: JSON.stringify(history),
        items: { create: orderItems },
      },
      select: { id: true, orderNumber: true, total: true },
    });

    const today = localDateKey(now);
    const todayRow = await tx.trafficDaily.findUnique({ where: { date: today } });
    if (todayRow) {
      await tx.trafficDaily.update({
        where: { date: today },
        data: {
          purchases: { increment: 1 },
          revenue: { increment: total },
          profit: { increment: round2(total * 0.4) },
        },
      });
    }

    await tx.activityLog.create({
      data: {
        type: 'ORDER',
        messageEn: `New order ${order.orderNumber} placed by ${input.customerName} · $${total.toFixed(2)}`,
        messageAr: `تم إنشاء الطلب ${order.orderNumber} بواسطة ${input.customerName} · $${total.toFixed(2)}`,
        actor: 'Storefront',
      },
    });

    return order.id;
  });

  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
  return decorateOrder(order);
}

export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  note?: string | null,
  actor = 'Admin'
) {
  const updatedId = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new AppError(404, 'Order not found.', 'ORDER_NOT_FOUND');
    if (order.status === nextStatus) return order.id;

    if (nextStatus === 'CANCELLED') {
      for (const item of order.items) {
        await tx.productVariant.update({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity }, soldCount: { decrement: item.quantity } },
        });
      }
    } else if (order.status === 'CANCELLED') {
      // Re-opening a cancelled order must re-reserve stock atomically.
      for (const item of order.items) {
        const reserved = await tx.productVariant.updateMany({
          where: { id: item.variantId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity }, soldCount: { increment: item.quantity } },
        });
        if (reserved.count !== 1) {
          throw new AppError(
            409,
            `Cannot reopen order: ${item.productNameEn} (${item.variantLabelEn}) does not have enough stock.`,
            'INSUFFICIENT_STOCK'
          );
        }
      }
    }

    const history = parseJson<StatusEvent[]>(order.statusHistoryJson, []);
    history.push({
      status: nextStatus,
      at: new Date().toISOString(),
      note: note?.trim() || `Status updated to ${nextStatus}`,
      actor,
    });

    await tx.order.update({
      where: { id: order.id },
      data: { status: nextStatus, statusHistoryJson: JSON.stringify(history) },
    });

    await tx.activityLog.create({
      data: {
        type: 'ORDER',
        messageEn: `Order ${order.orderNumber} moved ${order.status} → ${nextStatus}`,
        messageAr: `تم تحديث الطلب ${order.orderNumber} من ${order.status} إلى ${nextStatus}`,
        actor,
      },
    });

    if (nextStatus === 'CANCELLED') {
      const today = localDateKey();
      const todayRow = await tx.trafficDaily.findUnique({ where: { date: today } });
      if (todayRow) {
        await tx.trafficDaily.update({
          where: { date: today },
          data: {
            purchases: { decrement: 1 },
            revenue: { decrement: order.total },
            profit: { decrement: round2(order.total * 0.4) },
          },
        });
      }
    }

    return order.id;
  });

  const order = await prisma.order.findUniqueOrThrow({ where: { id: updatedId }, include: orderInclude });
  return decorateOrder(order);
}
