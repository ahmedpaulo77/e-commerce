import { Prisma, type Coupon } from '@prisma/client';
import { parseJson, round2 } from '../lib/http';

export const productInclude = {
  category: true,
  variants: { orderBy: [{ price: 'asc' }, { sku: 'asc' }] },
} satisfies Prisma.ProductInclude;

export type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function mapProduct(product: ProductWithRelations) {
  const prices = product.variants.map((v) => v.price);
  const compareAt = product.variants
    .map((v) => v.compareAtPrice)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
  const totalSold = product.variants.reduce((sum, v) => sum + v.soldCount, 0);
  const compareAtPrice = compareAt.length ? Math.max(...compareAt) : null;
  const discountPercent =
    compareAtPrice && compareAtPrice > minPrice
      ? Math.round(((compareAtPrice - minPrice) / compareAtPrice) * 100)
      : 0;

  return {
    id: product.id,
    slug: product.slug,
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    descriptionEn: product.descriptionEn,
    descriptionAr: product.descriptionAr,
    brand: product.brand,
    warrantyMonths: product.warrantyMonths,
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    rating: product.rating,
    reviewCount: product.reviewCount,
    imageUrl: product.imageUrl,
    gallery: parseJson<string[]>(product.galleryJson, []),
    specs: parseJson<Array<{ labelEn: string; labelAr: string; valueEn: string; valueAr: string }>>(
      product.specsJson,
      []
    ),
    categoryId: product.categoryId,
    category: {
      id: product.category.id,
      slug: product.category.slug,
      nameEn: product.category.nameEn,
      nameAr: product.category.nameAr,
      icon: product.category.icon,
    },
    variants: product.variants,
    priceMin: minPrice,
    priceMax: maxPrice,
    compareAtPrice,
    discountPercent,
    totalStock,
    totalSold,
    inStock: totalStock > 0,
    variantCount: product.variants.length,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export type MappedProduct = ReturnType<typeof mapProduct>;

export type CouponReason =
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'EXHAUSTED'
  | 'MIN_ORDER';

export interface CouponEvaluation {
  valid: boolean;
  reason?: CouponReason;
  discount: number;
  coupon?: Coupon;
  message?: string;
}

export function evaluateCoupon(coupon: Coupon | null, subtotal: number, now = new Date()): CouponEvaluation {
  if (!coupon) return { valid: false, reason: 'NOT_FOUND', discount: 0, message: 'Coupon code was not found.' };
  if (!coupon.isActive) {
    return { valid: false, reason: 'INACTIVE', discount: 0, coupon, message: 'This coupon is no longer active.' };
  }
  if (coupon.expiresAt.getTime() <= now.getTime()) {
    return { valid: false, reason: 'EXPIRED', discount: 0, coupon, message: 'This coupon has expired.' };
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, reason: 'EXHAUSTED', discount: 0, coupon, message: 'This coupon has reached its usage limit.' };
  }
  if (subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      reason: 'MIN_ORDER',
      discount: 0,
      coupon,
      message: `A minimum order of $${coupon.minOrderAmount.toFixed(2)} is required.`,
    };
  }

  let discount = coupon.type === 'PERCENT' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.maxDiscount !== null) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(discount, subtotal);
  return { valid: true, discount: round2(discount), coupon };
}

export function couponPublic(coupon: Coupon, subtotal: number, discount: number) {
  return {
    code: coupon.code,
    type: coupon.type,
    value: coupon.value,
    descriptionEn: coupon.descriptionEn,
    descriptionAr: coupon.descriptionAr,
    discount,
    minOrderAmount: coupon.minOrderAmount,
    expiresAt: coupon.expiresAt,
  };
}
