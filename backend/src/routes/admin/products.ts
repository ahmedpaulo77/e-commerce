import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, slugify } from '../../lib/http';
import { mapProduct, productInclude } from '../../services/catalog';
import { assertDeleteAllowed, isDemoMode } from '../../middleware/demoGuard';

const router = Router();

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .nullable()
  .transform((value) => (value ? value : null));

const variantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().max(48).optional().or(z.literal('')),
  labelEn: z.string().trim().min(1, 'English variant label is required.').max(90),
  labelAr: z.string().trim().min(1, 'Arabic variant label is required.').max(90),
  colorNameEn: z.string().trim().min(1, 'Color name (EN) is required.').max(40),
  colorNameAr: z.string().trim().min(1, 'Color name (AR) is required.').max(40),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hex must look like #1E293B.')
    .default('#1E293B'),
  capacity: optionalText,
  wattage: optionalText,
  price: z.coerce.number().min(0, 'Price cannot be negative.').max(1000000),
  compareAtPrice: z.coerce.number().min(0).max(1000000).optional().nullable(),
  stock: z.coerce.number().int().min(0).max(1000000),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000).default(10),
  reorderQty: z.coerce.number().int().min(1).max(100000).default(50),
  daysOfSupply: z.coerce.number().int().min(0).max(3650).default(30),
});

const specSchema = z.object({
  labelEn: z.string().trim().min(1).max(80),
  labelAr: z.string().trim().min(1).max(80),
  valueEn: z.string().trim().min(1).max(160),
  valueAr: z.string().trim().min(1).max(160),
});

const productSchema = z.object({
  nameEn: z.string().trim().min(2, 'English product name is required.').max(120),
  nameAr: z.string().trim().min(2, 'Arabic product name is required.').max(140),
  descriptionEn: z.string().trim().min(10, 'English description should be at least 10 characters.').max(4000),
  descriptionAr: z.string().trim().min(10, 'Arabic description should be at least 10 characters.').max(4000),
  brand: z.string().trim().min(1, 'Brand is required.').max(60),
  categoryId: z.string().min(1, 'Category is required.'),
  warrantyMonths: z.coerce.number().int().min(0).max(120).default(12),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  rating: z.coerce.number().min(0).max(5).default(4.7),
  reviewCount: z.coerce.number().int().min(0).max(1000000).default(0),
  imageUrl: z.string().trim().url('Main image must be a valid URL.').max(1000),
  gallery: z.array(z.string().trim().url()).max(12).default([]),
  specs: z.array(specSchema).max(30).default([]),
  variants: z.array(variantSchema).min(1, 'At least one variant is required.'),
});

type VariantInput = z.infer<typeof variantSchema>;

async function uniqueSlug(base: string, ignoreId?: string): Promise<string> {
  const clean = slugify(base) || 'product';
  let candidate = clean;
  let n = 2;
  while (true) {
    const existing = await prisma.product.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === ignoreId) return candidate;
    candidate = `${clean}-${n}`;
    n += 1;
  }
}

function skuSegment(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6);
}

async function generateSku(tx: Prisma.TransactionClient, nameEn: string, variant: VariantInput, index: number): Promise<string> {
  const prefix = skuSegment(nameEn.split(/\s+/).slice(0, 2).join('')) || 'HDT';
  const color = skuSegment(variant.colorNameEn).slice(0, 3) || 'CLR';
  const config = skuSegment(variant.capacity || variant.wattage || '') || String(index + 1);
  const base = `${prefix}-${color}-${config}`.slice(0, 38);
  let candidate = base;
  let n = 2;
  while (true) {
    const existing = await tx.productVariant.findUnique({ where: { sku: candidate }, select: { id: true } });
    if (!existing) return candidate;
    candidate = `${base}-${n}`;
    n += 1;
  }
}

function variantData(variant: VariantInput) {
  return {
    labelEn: variant.labelEn,
    labelAr: variant.labelAr,
    colorNameEn: variant.colorNameEn,
    colorNameAr: variant.colorNameAr,
    colorHex: variant.colorHex,
    capacity: variant.capacity || null,
    wattage: variant.wattage || null,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice && variant.compareAtPrice > 0 ? variant.compareAtPrice : null,
    stock: variant.stock,
    lowStockThreshold: variant.lowStockThreshold,
    reorderQty: variant.reorderQty,
    daysOfSupply: variant.daysOfSupply,
  };
}

function handleProductError(error: unknown): never {
  if (error instanceof AppError) throw error;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target) ? (error.meta?.target as string[]).join(', ') : 'field';
      throw new AppError(409, `A unique value is already in use (${target}). Check the SKU or product name.`, 'DUPLICATE_VALUE');
    }
    if (error.code === 'P2003') {
      throw new AppError(409, 'This record is referenced by existing orders and cannot be deleted.', 'REFERENCE_CONFLICT');
    }
  }
  throw error;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const where: Prisma.ProductWhereInput = search
      ? {
          OR: [
            { nameEn: { contains: search } },
            { nameAr: { contains: search } },
            { brand: { contains: search } },
            { variants: { some: { sku: { contains: search } } } },
          ],
        }
      : {};
    const products = await prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ items: products.map(mapProduct) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = productSchema.parse(req.body);
    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError(400, 'Selected category does not exist.', 'CATEGORY_NOT_FOUND');

    try {
      const product = await prisma.$transaction(async (tx) => {
        const slug = await uniqueSlug(input.nameEn);
        const created = await tx.product.create({
          data: {
            slug,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            descriptionEn: input.descriptionEn,
            descriptionAr: input.descriptionAr,
            brand: input.brand,
            categoryId: input.categoryId,
            warrantyMonths: input.warrantyMonths,
            isFeatured: input.isFeatured,
            isBestSeller: input.isBestSeller,
            rating: input.rating,
            reviewCount: input.reviewCount,
            imageUrl: input.imageUrl,
            galleryJson: JSON.stringify(input.gallery),
            specsJson: JSON.stringify(input.specs),
          },
        });
        for (let i = 0; i < input.variants.length; i += 1) {
          const variant = input.variants[i];
          let sku = variant.sku?.trim().toUpperCase();
          if (sku) {
            const taken = await tx.productVariant.findUnique({ where: { sku }, select: { id: true } });
            if (taken) throw new AppError(409, `SKU ${sku} is already in use.`, 'SKU_TAKEN');
          } else {
            sku = await generateSku(tx, input.nameEn, variant, i);
          }
          await tx.productVariant.create({
            data: { ...variantData(variant), sku, productId: created.id },
          });
        }
        await tx.activityLog.create({
          data: {
            type: 'INVENTORY',
            messageEn: `Product "${input.nameEn}" created with ${input.variants.length} variant(s)`,
            messageAr: `تم إنشاء المنتج "${input.nameAr}" مع ${input.variants.length} خيار/خيارات`,
            actor: req.auth!.name,
          },
        });
        return created;
      });
      const full = await prisma.product.findUniqueOrThrow({ where: { id: product.id }, include: productInclude });
      res.status(201).json({ product: mapProduct(full) });
    } catch (error) {
      handleProductError(error);
    }
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const input = productSchema.parse(req.body);
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { variants: true },
    });
    if (!existing) throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError(400, 'Selected category does not exist.', 'CATEGORY_NOT_FOUND');

    const existingIds = new Set(existing.variants.map((v) => v.id));
    const incomingIds = new Set(input.variants.map((v) => v.id).filter((id): id is string => Boolean(id)));
    for (const id of incomingIds) {
      if (!existingIds.has(id)) {
        throw new AppError(400, 'One variant does not belong to this product.', 'VARIANT_MISMATCH');
      }
    }
    const removedIds = existing.variants.filter((v) => !incomingIds.has(v.id)).map((v) => v.id);

    if (removedIds.length) {
      if (isDemoMode()) {
        throw new AppError(
          403,
          'Removing existing variants is disabled while DEMO_MODE is enabled. Adjust stock or details instead.',
          'DEMO_MODE_GUARDED'
        );
      }
      const attached = await prisma.orderItem.count({ where: { variantId: { in: removedIds } } });
      if (attached > 0) {
        throw new AppError(
          409,
          'A variant you removed appears in past orders. Keep it and set its stock to 0 instead.',
          'VARIANT_HAS_ORDERS'
        );
      }
    }

    try {
      await prisma.$transaction(async (tx) => {
        const slug =
          existing.nameEn !== input.nameEn ? await uniqueSlug(input.nameEn, existing.id) : existing.slug;
        await tx.product.update({
          where: { id: existing.id },
          data: {
            slug,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            descriptionEn: input.descriptionEn,
            descriptionAr: input.descriptionAr,
            brand: input.brand,
            categoryId: input.categoryId,
            warrantyMonths: input.warrantyMonths,
            isFeatured: input.isFeatured,
            isBestSeller: input.isBestSeller,
            rating: input.rating,
            reviewCount: input.reviewCount,
            imageUrl: input.imageUrl,
            galleryJson: JSON.stringify(input.gallery),
            specsJson: JSON.stringify(input.specs),
          },
        });

        if (removedIds.length) {
          await tx.productVariant.deleteMany({ where: { id: { in: removedIds }, productId: existing.id } });
        }

        for (let i = 0; i < input.variants.length; i += 1) {
          const variant = input.variants[i];
          let sku = variant.sku?.trim().toUpperCase();
          if (sku) {
            const taken = await tx.productVariant.findFirst({
              where: { sku, NOT: variant.id ? { id: variant.id } : undefined },
              select: { id: true },
            });
            if (taken) throw new AppError(409, `SKU ${sku} is already in use.`, 'SKU_TAKEN');
          }
          if (variant.id) {
            await tx.productVariant.update({
              where: { id: variant.id },
              data: { ...variantData(variant), ...(sku ? { sku } : {}) },
            });
          } else {
            const generated = sku || (await generateSku(tx, input.nameEn, variant, i));
            await tx.productVariant.create({
              data: { ...variantData(variant), sku: generated, productId: existing.id },
            });
          }
        }

        await tx.activityLog.create({
          data: {
            type: 'INVENTORY',
            messageEn: `Product "${input.nameEn}" updated (${input.variants.length} variants, stock synced)`,
            messageAr: `تم تحديث المنتج "${input.nameAr}" (${input.variants.length} خيار، تمت مزامنة المخزون)`,
            actor: req.auth!.name,
          },
        });
      });
      const full = await prisma.product.findUniqueOrThrow({ where: { id: existing.id }, include: productInclude });
      res.json({ product: mapProduct(full) });
    } catch (error) {
      handleProductError(error);
    }
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    assertDeleteAllowed('Product');
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { variants: { select: { id: true } } },
    });
    if (!existing) throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
    const variantIds = existing.variants.map((v) => v.id);
    const attached = variantIds.length
      ? await prisma.orderItem.count({ where: { variantId: { in: variantIds } } })
      : 0;
    if (attached > 0) {
      throw new AppError(409, 'This product appears in past orders and cannot be deleted.', 'PRODUCT_HAS_ORDERS');
    }
    await prisma.product.delete({ where: { id: existing.id } });
    await prisma.activityLog.create({
      data: {
        type: 'INVENTORY',
        messageEn: `Product "${existing.nameEn}" deleted`,
        messageAr: `تم حذف المنتج "${existing.nameAr}"`,
        actor: req.auth!.name,
      },
    });
    res.json({ ok: true });
  })
);

const restockSchema = z.object({ quantity: z.coerce.number().int().min(1).max(100000).optional() });

router.post(
  '/variants/:id/restock',
  asyncHandler(async (req, res) => {
    const input = restockSchema.parse(req.body ?? {});
    const existing = await prisma.productVariant.findUnique({
      where: { id: req.params.id },
      include: { product: true },
    });
    if (!existing) throw new AppError(404, 'Variant not found.', 'VARIANT_NOT_FOUND');
    const quantity = input.quantity ?? existing.reorderQty;
    const variant = await prisma.productVariant.update({
      where: { id: existing.id },
      data: { stock: { increment: quantity } },
      include: { product: true },
    });
    await prisma.activityLog.create({
      data: {
        type: 'INVENTORY',
        messageEn: `Restocked ${variant.sku} (${variant.product.nameEn}) by ${quantity} units — ${variant.stock} now available`,
        messageAr: `تمت إعادة تخزين ${variant.sku} (${variant.product.nameAr}) بمقدار ${quantity} وحدة — المتاح الآن ${variant.stock}`,
        actor: req.auth!.name,
      },
    });
    res.json({ variant, added: quantity });
  })
);

export default router;
