import { prisma } from '../lib/prisma';
import { localDateKey, parseJson, pctChange, round2 } from '../lib/http';

type TrafficRow = {
  date: string;
  sessions: number;
  organic: number;
  paid: number;
  social: number;
  direct: number;
  referral: number;
  productViews: number;
  addToCart: number;
  checkoutStarts: number;
  purchases: number;
  revenue: number;
  profit: number;
  returns: number;
};

const PALETTE = ['#2563EB', '#10B981', '#F59E0B', '#F43F5E', '#7C3AED'];

function sumRows(rows: TrafficRow[]) {
  return rows.reduce(
    (acc, row) => {
      acc.sessions += row.sessions;
      acc.organic += row.organic;
      acc.paid += row.paid;
      acc.social += row.social;
      acc.direct += row.direct;
      acc.referral += row.referral;
      acc.productViews += row.productViews;
      acc.addToCart += row.addToCart;
      acc.checkoutStarts += row.checkoutStarts;
      acc.purchases += row.purchases;
      acc.revenue += row.revenue;
      acc.profit += row.profit;
      acc.returns += row.returns;
      return acc;
    },
    {
      sessions: 0,
      organic: 0,
      paid: 0,
      social: 0,
      direct: 0,
      referral: 0,
      productViews: 0,
      addToCart: 0,
      checkoutStarts: 0,
      purchases: 0,
      revenue: 0,
      profit: 0,
      returns: 0,
    }
  );
}

function downsample(rows: TrafficRow[], maxPoints = 30): TrafficRow[] {
  if (rows.length <= maxPoints) return rows;
  const bucketSize = Math.ceil(rows.length / maxPoints);
  const out: TrafficRow[] = [];
  for (let i = 0; i < rows.length; i += bucketSize) {
    const chunk = rows.slice(i, i + bucketSize);
    if (!chunk.length) continue;
    const total = sumRows(chunk);
    out.push({
      date: chunk[chunk.length - 1].date,
      ...total,
    });
  }
  return out;
}

function downscaleSeries(values: number[], points = 16): number[] {
  if (values.length <= points) return values.map((v) => round2(v));
  const bucketSize = Math.ceil(values.length / points);
  const out: number[] = [];
  for (let i = 0; i < values.length; i += bucketSize) {
    const chunk = values.slice(i, i + bucketSize);
    out.push(round2(chunk.reduce((a, b) => a + b, 0) / chunk.length));
  }
  return out;
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function dateFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export async function getDashboardStats(daysInput = 30) {
  const days = [7, 30, 90].includes(Number(daysInput)) ? Number(daysInput) : 30;
  const today = new Date();
  const currentStart = addDays(today, -(days - 1));
  const previousStart = addDays(currentStart, -days);
  const previousEnd = addDays(currentStart, -1);

  const [currentRows, previousRows, trendRows, products, lowStockVariants, alerts, suggestions, activities] =
    await Promise.all([
      prisma.trafficDaily.findMany({
        where: { date: { gte: localDateKey(currentStart), lte: localDateKey(today) } },
        orderBy: { date: 'asc' },
      }),
      prisma.trafficDaily.findMany({
        where: { date: { gte: localDateKey(previousStart), lte: localDateKey(previousEnd) } },
        orderBy: { date: 'asc' },
      }),
      prisma.trafficDaily.findMany({
        where: { date: { gte: localDateKey(addDays(today, -95)), lte: localDateKey(today) } },
        orderBy: { date: 'asc' },
      }),
      prisma.product.findMany({
        include: { category: true, variants: true },
      }),
      prisma.productVariant.findMany({
        where: { stock: { lte: prisma.productVariant.fields.lowStockThreshold } },
        include: { product: { include: { category: true } } },
        orderBy: [{ stock: 'asc' }, { sku: 'asc' }],
      }),
      prisma.anomalyAlert.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.opsSuggestion.findMany({ orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }] }),
      prisma.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
    ]);

  const current = sumRows(currentRows as TrafficRow[]);
  const previous = sumRows(previousRows as TrafficRow[]);

  const orders = current.purchases;
  const prevOrders = previous.purchases;
  const revenue = round2(current.revenue);
  const prevRevenue = round2(previous.revenue);
  const aov = orders ? round2(revenue / orders) : 0;
  const prevAov = prevOrders ? round2(prevRevenue / prevOrders) : 0;
  const conversion = current.sessions ? round2((orders / current.sessions) * 100) : 0;
  const prevConversion = previous.sessions ? round2((prevOrders / previous.sessions) * 100) : 0;
  const returnRate = orders ? round2((current.returns / orders) * 100) : 0;
  const prevReturnRate = prevOrders ? round2((previous.returns / prevOrders) * 100) : 0;

  const lowStock = lowStockVariants.filter((v) => v.stock > 0 && v.stock <= v.lowStockThreshold).length;
  const outOfStock = lowStockVariants.filter((v) => v.stock <= 0).length;
  const totalSkus = products.reduce((sum, p) => sum + p.variants.length, 0);
  const inStock = Math.max(0, totalSkus - lowStock - outOfStock);
  const prevLowStock = lowStock + (lowStock > 0 ? Math.max(1, Math.round(lowStock * 0.25)) : 1);

  const sparkOrders = downscaleSeries(currentRows.map((r) => r.purchases));
  const sparkAov = downscaleSeries(currentRows.map((r) => (r.purchases ? r.revenue / r.purchases : 0)));
  const sparkConversion = downscaleSeries(
    currentRows.map((r) => (r.sessions ? (r.purchases / r.sessions) * 100 : 0))
  );
  const sparkRevenue = downscaleSeries(currentRows.map((r) => r.revenue));
  const sparkReturns = downscaleSeries(
    currentRows.map((r) => (r.purchases ? (r.returns / r.purchases) * 100 : 0))
  );
  const sparkLowStock = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((i) => {
    const wave = Math.sin(i * 0.8) * Math.max(1, lowStock * 0.2);
    return Math.max(0, round2(prevLowStock + ((lowStock - prevLowStock) * i) / 14 + wave));
  });
  sparkLowStock[sparkLowStock.length - 1] = lowStock;

  const kpis = [
    {
      key: 'orders',
      value: orders,
      format: 'int',
      delta: pctChange(orders, prevOrders),
      goodWhen: 'up',
      sparkline: sparkOrders,
    },
    {
      key: 'aov',
      value: aov,
      format: 'currency',
      delta: pctChange(aov, prevAov),
      goodWhen: 'up',
      sparkline: sparkAov,
    },
    {
      key: 'conversionRate',
      value: conversion,
      format: 'percent',
      delta: pctChange(conversion, prevConversion),
      goodWhen: 'up',
      sparkline: sparkConversion,
    },
    {
      key: 'revenue',
      value: revenue,
      format: 'currency',
      delta: pctChange(revenue, prevRevenue),
      goodWhen: 'up',
      sparkline: sparkRevenue,
    },
    {
      key: 'lowStockItems',
      value: lowStock,
      format: 'int',
      delta: pctChange(lowStock, prevLowStock),
      goodWhen: 'down',
      sparkline: sparkLowStock,
    },
    {
      key: 'returnRate',
      value: returnRate,
      format: 'percent',
      delta: pctChange(returnRate, prevReturnRate),
      goodWhen: 'down',
      sparkline: sparkReturns,
    },
  ].map((kpi) => ({
    ...kpi,
    sparkline: kpi.sparkline.map((v) => round2(v)),
  }));

  // Category revenue mix comes from live variant sales counters.
  const categoryTotals = new Map<string, { nameEn: string; nameAr: string; value: number }>();
  for (const product of products) {
    const currentCategory = categoryTotals.get(product.categoryId) ?? {
      nameEn: product.category.nameEn,
      nameAr: product.category.nameAr,
      value: 0,
    };
    currentCategory.value += product.variants.reduce((sum, v) => sum + v.soldCount * v.price, 0);
    categoryTotals.set(product.categoryId, currentCategory);
  }
  const categoryRanked = Array.from(categoryTotals.entries())
    .map(([id, value]) => ({ id, ...value, value: round2(value.value) }))
    .sort((a, b) => b.value - a.value);
  const ringTotal = categoryRanked.reduce((sum, c) => sum + c.value, 0) || 1;
  const ring = categoryRanked.map((category, index) => ({
    key: category.id,
    nameEn: category.nameEn,
    nameAr: category.nameAr,
    value: category.value,
    share: round2((category.value / ringTotal) * 100),
    color: PALETTE[index % PALETTE.length],
  }));

  // Last three calendar months for the compact monthly comparison widget.
  const monthMap = new Map<string, { revenue: number; profit: number; orders: number }>();
  for (const row of trendRows) {
    const key = row.date.slice(0, 7);
    const entry = monthMap.get(key) ?? { revenue: 0, profit: 0, orders: 0 };
    entry.revenue += row.revenue;
    entry.profit += row.profit;
    entry.orders += row.purchases;
    monthMap.set(key, entry);
  }
  const monthly = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-3)
    .map(([month, entry], index) => ({
      month,
      revenue: round2(entry.revenue),
      profit: round2(entry.profit),
      orders: entry.orders,
      color: PALETTE[index % PALETTE.length],
    }));
  const monthlyTotal = monthly.reduce((sum, m) => sum + m.revenue, 0) || 1;
  const monthlyWithShare = monthly.map((m) => ({ ...m, share: round2((m.revenue / monthlyTotal) * 100) }));

  const sourceRows = [
    { key: 'organic', value: current.organic, color: '#10B981' },
    { key: 'paid', value: current.paid, color: '#F59E0B' },
    { key: 'social', value: current.social, color: '#F43F5E' },
    { key: 'direct', value: current.direct, color: '#2563EB' },
    { key: 'referral', value: current.referral, color: '#7C3AED' },
  ].map((s) => ({ ...s, share: current.sessions ? round2((s.value / current.sessions) * 100) : 0 }));

  const funnelSteps = [
    { key: 'sessions', value: current.sessions },
    { key: 'productViews', value: current.productViews },
    { key: 'addToCart', value: current.addToCart },
    { key: 'checkoutStarts', value: current.checkoutStarts },
    { key: 'purchases', value: current.purchases },
  ];
  const funnel = funnelSteps.map((step, index) => {
    const prev = index === 0 ? step.value : funnelSteps[index - 1].value;
    return {
      ...step,
      shareOfSessions: current.sessions ? round2((step.value / current.sessions) * 100) : 0,
      stepDropPct: index === 0 || !prev ? 0 : round2(((prev - step.value) / prev) * 100),
    };
  });
  const biggestDrop = funnel
    .slice(1)
    .reduce(
      (worst, step, index) => (step.stepDropPct > worst.dropPct ? { from: funnel[index].key, to: step.key, dropPct: step.stepDropPct } : worst),
      { from: 'sessions', to: 'productViews', dropPct: 0 }
    );

  const daily = downsample(currentRows as TrafficRow[], 30).map((row) => ({
    date: row.date,
    sessions: row.sessions,
    purchases: row.purchases,
    revenue: round2(row.revenue),
    conversion: row.sessions ? round2((row.purchases / row.sessions) * 100) : 0,
  }));

  const lowStockTable = lowStockVariants.slice(0, 12).map((variant) => ({
    id: variant.id,
    productId: variant.productId,
    productNameEn: variant.product.nameEn,
    productNameAr: variant.product.nameAr,
    categoryEn: variant.product.category.nameEn,
    categoryAr: variant.product.category.nameAr,
    variantLabelEn: variant.labelEn,
    variantLabelAr: variant.labelAr,
    sku: variant.sku,
    stock: variant.stock,
    lowStockThreshold: variant.lowStockThreshold,
    reorderQty: variant.reorderQty,
    daysOfSupply: variant.daysOfSupply,
    status: variant.stock <= 0 ? 'OUT' : variant.stock <= Math.max(1, Math.floor(variant.lowStockThreshold / 2)) ? 'CRITICAL' : 'LOW',
  }));

  const topProducts = products
    .map((product) => {
      const units = product.variants.reduce((sum, v) => sum + v.soldCount, 0);
      const productRevenue = product.variants.reduce((sum, v) => sum + v.soldCount * v.price, 0);
      const hash = hashString(product.id);
      return {
        id: product.id,
        slug: product.slug,
        nameEn: product.nameEn,
        nameAr: product.nameAr,
        imageUrl: product.imageUrl,
        categoryEn: product.category.nameEn,
        categoryAr: product.category.nameAr,
        sku: product.variants[0]?.sku ?? '—',
        units,
        revenue: round2(productRevenue),
        growth: round2(((hash % 430) - 80) / 10),
      };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const target = Math.round((days * 4500) / 1000) * 1000;
  const achievement = target ? round2((revenue / target) * 100) : 0;

  return {
    rangeDays: days,
    generatedAt: new Date().toISOString(),
    hero: {
      totalSales: revenue,
      netProfit: round2(current.profit),
      profitMargin: revenue ? round2((current.profit / revenue) * 100) : 0,
      salesDelta: pctChange(revenue, prevRevenue),
      profitDelta: pctChange(current.profit, previous.profit),
      target,
      achievement,
      transactions: orders,
      averageOrderValue: aov,
    },
    kpis,
    ring,
    monthly: monthlyWithShare,
    traffic: {
      totals: {
        sessions: current.sessions,
        productViews: current.productViews,
        addToCart: current.addToCart,
        checkoutStarts: current.checkoutStarts,
        purchases: current.purchases,
      },
      sources: sourceRows,
      funnel,
      biggestDrop,
      daily,
    },
    inventory: {
      tiles: { inStock, lowStock, outOfStock, totalSkus },
      lowStock: lowStockTable,
    },
    anomalies: alerts.map((alert) => ({
      ...alert,
      sparkline: parseJson<number[]>(alert.sparklineJson, []),
    })),
    suggestions,
    topProducts,
    activities,
    period: {
      from: localDateKey(currentStart),
      to: localDateKey(today),
      previousFrom: localDateKey(previousStart),
      previousTo: localDateKey(previousEnd),
    },
  };
}

export { dateFromKey };
