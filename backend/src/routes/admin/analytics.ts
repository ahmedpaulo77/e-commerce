import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler } from '../../lib/http';
import { getDashboardStats } from '../../services/analytics';

const router = Router();

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const stats = await getDashboardStats(Number(req.query.days) || 30);
    res.json(stats);
  })
);

const anomalySchema = z.object({ status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']) });

router.patch(
  '/anomalies/:id',
  asyncHandler(async (req, res) => {
    const input = anomalySchema.parse(req.body);
    const existing = await prisma.anomalyAlert.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Anomaly alert not found.', 'ANOMALY_NOT_FOUND');
    const anomaly = await prisma.anomalyAlert.update({
      where: { id: existing.id },
      data: { status: input.status },
    });
    await prisma.activityLog.create({
      data: {
        type: 'ALERT',
        messageEn: `Anomaly "${existing.titleEn}" marked ${input.status.toLowerCase()}`,
        messageAr: `تم تحويل التنبيه "${existing.titleAr}" إلى ${input.status}`,
        actor: req.auth!.name,
      },
    });
    res.json({ anomaly });
  })
);

const suggestionSchema = z.object({
  actionStatus: z.enum(['PENDING', 'APPLIED', 'TASK_CREATED', 'DISMISSED']),
});

router.patch(
  '/suggestions/:id',
  asyncHandler(async (req, res) => {
    const input = suggestionSchema.parse(req.body);
    const existing = await prisma.opsSuggestion.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Suggestion not found.', 'SUGGESTION_NOT_FOUND');

    const suggestion = await prisma.$transaction(async (tx) => {
      let restocked: { sku: string; quantity: number } | null = null;
      if (
        input.actionStatus === 'APPLIED' &&
        existing.actionStatus !== 'APPLIED' &&
        existing.targetSku
      ) {
        const variant = await tx.productVariant.findUnique({ where: { sku: existing.targetSku } });
        if (variant) {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stock: { increment: variant.reorderQty } },
          });
          restocked = { sku: variant.sku, quantity: variant.reorderQty };
        }
      }
      const updated = await tx.opsSuggestion.update({
        where: { id: existing.id },
        data: { actionStatus: input.actionStatus },
      });
      await tx.activityLog.create({
        data: {
          type: 'OPS',
          messageEn: restocked
            ? `Suggestion applied — restocked ${restocked.sku} by ${restocked.quantity} units`
            : `Suggestion "${existing.titleEn}" marked ${input.actionStatus.replace('_', ' ').toLowerCase()}`,
          messageAr: restocked
            ? `تم تطبيق الاقتراح — إعادة تخزين ${restocked.sku} بمقدار ${restocked.quantity} وحدة`
            : `تم تحديث الاقتراح "${existing.titleAr}" إلى ${input.actionStatus}`,
          actor: req.auth!.name,
        },
      });
      return { updated, restocked };
    });

    res.json({ suggestion: suggestion.updated, restocked: suggestion.restocked });
  })
);

export default router;
