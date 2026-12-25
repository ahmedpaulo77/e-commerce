import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma';
import { localDateKey, round2 } from './lib/http';
import { categorySeed, productSeed } from './seed-data';

function addDays(base: Date, delta: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
}

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function clearDatabase() {
  await prisma.activityLog.deleteMany();
  await prisma.opsSuggestion.deleteMany();
  await prisma.anomalyAlert.deleteMany();
  await prisma.trafficDaily.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.shippingZone.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
}

export async function seedDatabase(options: { force?: boolean } = {}): Promise<{ seeded: boolean; products: number }> {
  const existing = await prisma.category.count();
  if (existing > 0 && !options.force) {
    return { seeded: false, products: await prisma.product.count() };
  }
  if (options.force) await clearDatabase();

  const adminHash = await bcrypt.hash('Admin123!', 11);
  const customerHash = await bcrypt.hash('Demo1234!', 11);
  await prisma.user.createMany({
    data: [
      {
        email: 'admin@helidata.tech',
        name: 'Layla Mansour',
        phone: '+20 100 000 0142',
        passwordHash: adminHash,
        role: 'ADMIN',
      },
      {
        email: 'demo@helidata.tech',
        name: 'Omar Hassan',
        phone: '+20 100 555 0184',
        passwordHash: customerHash,
        role: 'CUSTOMER',
      },
    ],
  });
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@helidata.tech' } });
  const demoCustomer = await prisma.user.findUniqueOrThrow({ where: { email: 'demo@helidata.tech' } });

  const categoryBySlug = new Map<string, { id: string }>();
  for (const category of categorySeed) {
    const created = await prisma.category.create({ data: category });
    categoryBySlug.set(category.slug, { id: created.id });
  }

  const variantsBySku = new Map<string, { id: string; sku: string; price: number; labelEn: string; labelAr: string; productNameEn: string; productNameAr: string; imageUrl: string }>();
  for (const product of productSeed) {
    const category = categoryBySlug.get(product.categorySlug);
    if (!category) throw new Error(`Missing category ${product.categorySlug}`);
    const created = await prisma.product.create({
      data: {
        slug: product.slug,
        nameEn: product.nameEn,
        nameAr: product.nameAr,
        descriptionEn: product.descriptionEn,
        descriptionAr: product.descriptionAr,
        brand: product.brand,
        categoryId: category.id,
        warrantyMonths: product.warrantyMonths,
        isFeatured: product.isFeatured,
        isBestSeller: product.isBestSeller,
        rating: product.rating,
        reviewCount: product.reviewCount,
        imageUrl: product.imageUrl,
        galleryJson: JSON.stringify(product.gallery),
        specsJson: JSON.stringify(product.specs),
        variants: {
          create: product.variants.map((variant) => ({
            sku: variant.sku,
            labelEn: variant.labelEn,
            labelAr: variant.labelAr,
            colorNameEn: variant.colorNameEn,
            colorNameAr: variant.colorNameAr,
            colorHex: variant.colorHex,
            capacity: variant.capacity ?? null,
            wattage: variant.wattage ?? null,
            price: variant.price,
            compareAtPrice: variant.compareAtPrice ?? null,
            stock: variant.stock,
            lowStockThreshold: variant.lowStockThreshold ?? 10,
            reorderQty: variant.reorderQty ?? 50,
            daysOfSupply: variant.daysOfSupply ?? 30,
            soldCount: variant.soldCount,
          })),
        },
      },
      include: { variants: true },
    });
    for (const variant of created.variants) {
      variantsBySku.set(variant.sku, {
        id: variant.id,
        sku: variant.sku,
        price: variant.price,
        labelEn: variant.labelEn,
        labelAr: variant.labelAr,
        productNameEn: created.nameEn,
        productNameAr: created.nameAr,
        imageUrl: created.imageUrl,
      });
    }
  }

  // Shipping zones across Egypt and Saudi Arabia.
  await prisma.shippingZone.createMany({
    data: [
      {
        cityEn: 'Cairo',
        cityAr: 'القاهرة',
        regionEn: 'Cairo & Nile Delta',
        regionAr: 'القاهرة والدلتا',
        fee: 4,
        freeAbove: 120,
        etaDays: '1–2 business days',
        sortOrder: 1,
      },
      {
        cityEn: 'Giza',
        cityAr: 'الجيزة',
        regionEn: 'Greater Cairo',
        regionAr: 'القاهرة الكبرى',
        fee: 5,
        freeAbove: 120,
        etaDays: '1–3 business days',
        sortOrder: 2,
      },
      {
        cityEn: 'Alexandria',
        cityAr: 'الإسكندرية',
        regionEn: 'Mediterranean Coast',
        regionAr: 'الساحل الشمالي',
        fee: 6,
        freeAbove: 140,
        etaDays: '2–4 business days',
        sortOrder: 3,
      },
      {
        cityEn: 'Riyadh',
        cityAr: 'الرياض',
        regionEn: 'Central Saudi Arabia',
        regionAr: 'وسط السعودية',
        fee: 9,
        freeAbove: 180,
        etaDays: '2–4 business days',
        sortOrder: 4,
      },
      {
        cityEn: 'Jeddah',
        cityAr: 'جدة',
        regionEn: 'Western Saudi Arabia',
        regionAr: 'غرب السعودية',
        fee: 9,
        freeAbove: 180,
        etaDays: '2–5 business days',
        sortOrder: 5,
      },
    ],
  });
  const zones = await prisma.shippingZone.findMany();
  const zoneByCity = new Map(zones.map((z) => [z.cityEn, z]));

  // Coupons: two active, one expired, one paused.
  await prisma.coupon.createMany({
    data: [
      {
        code: 'WELCOME10',
        descriptionEn: '10% off your first order — up to $25 off.',
        descriptionAr: 'خصم 10% على طلبك الأول — حتى 25 دولارًا.',
        type: 'PERCENT',
        value: 10,
        minOrderAmount: 50,
        maxDiscount: 25,
        usageLimit: 500,
        usedCount: 18,
        isActive: true,
        expiresAt: addDays(new Date(), 45),
      },
      {
        code: 'TECH15',
        descriptionEn: '15% off orders over $120 — up to $40 off.',
        descriptionAr: 'خصم 15% على الطلبات فوق 120 دولارًا — حتى 40 دولارًا.',
        type: 'PERCENT',
        value: 15,
        minOrderAmount: 120,
        maxDiscount: 40,
        usageLimit: 200,
        usedCount: 34,
        isActive: true,
        expiresAt: addDays(new Date(), 20),
      },
      {
        code: 'AUDIO20',
        descriptionEn: '20% off audio gear — summer listening event.',
        descriptionAr: 'خصم 20% على أجهزة الصوت — فعاليات الاستماع الصيفية.',
        type: 'PERCENT',
        value: 20,
        minOrderAmount: 100,
        maxDiscount: 30,
        usageLimit: 150,
        usedCount: 96,
        isActive: true,
        expiresAt: addDays(new Date(), -10),
      },
      {
        code: 'FLAT10',
        descriptionEn: '$10 off any order above $80.',
        descriptionAr: 'خصم 10 دولارات على أي طلب فوق 80 دولارًا.',
        type: 'FIXED',
        value: 10,
        minOrderAmount: 80,
        maxDiscount: null,
        usageLimit: 300,
        usedCount: 12,
        isActive: false,
        expiresAt: addDays(new Date(), 30),
      },
    ],
  });

  // Sample orders spanning every lifecycle state.
  type SampleItem = { sku: string; quantity: number };
  type SampleOrder = {
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    addressLine: string;
    city: string;
    items: SampleItem[];
    status: 'NEW' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
    paymentMethod: 'COD' | 'BANK_TRANSFER' | 'INSTAPAY';
    paymentReference?: string;
    couponCode?: string;
    notes?: string;
    createdHoursAgo: number;
    attachCustomer?: boolean;
  };
  const sampleOrders: SampleOrder[] = [
    {
      orderNumber: 'HD-1001',
      customerName: 'Omar Hassan',
      customerEmail: 'demo@helidata.tech',
      customerPhone: '+20 100 555 0184',
      addressLine: '12 Nile View Street, Zamalek',
      city: 'Cairo',
      items: [
        { sku: 'HD-APX-BLK', quantity: 1 },
        { sku: 'HD-ABP2-WHT', quantity: 2 },
      ],
      status: 'NEW',
      paymentMethod: 'COD',
      createdHoursAgo: 5,
      attachCustomer: true,
    },
    {
      orderNumber: 'HD-1002',
      customerName: 'Sara El-Masry',
      customerEmail: 'sara.elmasry@example.com',
      customerPhone: '+20 111 204 8821',
      addressLine: '28 Road 9, Maadi',
      city: 'Cairo',
      items: [
        { sku: 'HD-CHR2-RSE42', quantity: 1 },
        { sku: 'VC-GAN-WHT65', quantity: 1 },
      ],
      status: 'NEW',
      paymentMethod: 'INSTAPAY',
      paymentReference: 'IP-884120',
      createdHoursAgo: 16,
    },
    {
      orderNumber: 'HD-1003',
      customerName: 'Nour Adel',
      customerEmail: 'nour.adel@example.com',
      customerPhone: '+20 106 771 9034',
      addressLine: '6 El-Horeya Road, Dokki',
      city: 'Giza',
      items: [
        { sku: 'VC-GO-GRA20', quantity: 1 },
        { sku: 'HK-ARC-GRA', quantity: 1 },
      ],
      status: 'PROCESSING',
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'BT-229104',
      createdHoursAgo: 34,
    },
    {
      orderNumber: 'HD-1004',
      customerName: 'Faisal Al-Harbi',
      customerEmail: 'faisal.harbi@example.com',
      customerPhone: '+966 55 210 4478',
      addressLine: 'King Fahd Road, Al Olaya',
      city: 'Riyadh',
      items: [
        { sku: 'HH-AURA-CHR', quantity: 1 },
        { sku: 'HH-GLOW-E27X2', quantity: 2 },
      ],
      status: 'PROCESSING',
      paymentMethod: 'COD',
      createdHoursAgo: 50,
    },
    {
      orderNumber: 'HD-1005',
      customerName: 'Mariam Fathy',
      customerEmail: 'mariam.fathy@example.com',
      customerPhone: '+20 122 908 1177',
      addressLine: '18 Sidi Gaber Street, Smouha',
      city: 'Alexandria',
      items: [{ sku: 'NT-SWV-CHR', quantity: 1 }],
      status: 'SHIPPED',
      paymentMethod: 'COD',
      createdHoursAgo: 78,
    },
    {
      orderNumber: 'HD-1006',
      customerName: 'Layla Al-Qahtani',
      customerEmail: 'layla.q@example.com',
      customerPhone: '+966 54 782 3390',
      addressLine: 'Prince Sultan Road, Al Rawdah',
      city: 'Jeddah',
      items: [
        { sku: 'HH-GRD-WHT2K', quantity: 1 },
        { sku: 'VC-MAG-MID15', quantity: 1 },
      ],
      status: 'SHIPPED',
      paymentMethod: 'INSTAPAY',
      paymentReference: 'IP-552903',
      createdHoursAgo: 96,
    },
    {
      orderNumber: 'HD-1007',
      customerName: 'Karim Mostafa',
      customerEmail: 'karim.mostafa@example.com',
      customerPhone: '+20 101 337 8110',
      addressLine: '44 El-Nasr Street, Heliopolis',
      city: 'Cairo',
      items: [
        { sku: 'HK-K75-SLT-BRN', quantity: 1 },
        { sku: 'HK-ARC-OFF', quantity: 1 },
      ],
      status: 'DELIVERED',
      paymentMethod: 'COD',
      couponCode: 'WELCOME10',
      createdHoursAgo: 156,
      attachCustomer: true,
    },
    {
      orderNumber: 'HD-1008',
      customerName: 'Hana Saleh',
      customerEmail: 'hana.saleh@example.com',
      customerPhone: '+20 120 482 9921',
      addressLine: '5 El-Mehwar Street, Sheikh Zayed',
      city: 'Giza',
      items: [
        { sku: 'HD-CHRL-BLK', quantity: 1 },
        { sku: 'HH-GLOW-E27X4', quantity: 1 },
      ],
      status: 'DELIVERED',
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'BT-771052',
      createdHoursAgo: 202,
    },
    {
      orderNumber: 'HD-1009',
      customerName: 'Yousef Al-Otaibi',
      customerEmail: 'yousef.otaibi@example.com',
      customerPhone: '+966 50 633 9012',
      addressLine: 'Olaya Boulevard, Al Muruj',
      city: 'Riyadh',
      items: [
        { sku: 'HD-PLS-BLK', quantity: 1 },
        { sku: 'VC-GAN-BLK65', quantity: 1 },
      ],
      status: 'DELIVERED',
      paymentMethod: 'COD',
      createdHoursAgo: 252,
    },
    {
      orderNumber: 'HD-1010',
      customerName: 'Salma Nabil',
      customerEmail: 'salma.nabil@example.com',
      customerPhone: '+20 128 490 7712',
      addressLine: '22 Fouad Street, Manshiya',
      city: 'Alexandria',
      items: [{ sku: 'HD-APX-SGE', quantity: 1 }],
      status: 'CANCELLED',
      paymentMethod: 'COD',
      notes: 'Customer requested cancellation before dispatch.',
      createdHoursAgo: 128,
    },
    {
      orderNumber: 'HD-1011',
      customerName: 'Tarek Zaki',
      customerEmail: 'tarek.zaki@example.com',
      customerPhone: '+20 109 112 6650',
      addressLine: '9 Baghdad Street, Roushdy',
      city: 'Alexandria',
      items: [{ sku: 'NT-ORB-BLK11', quantity: 1 }],
      status: 'NEW',
      paymentMethod: 'INSTAPAY',
      paymentReference: 'IP-310477',
      createdHoursAgo: 2,
    },
  ];

  for (const sample of sampleOrders) {
    const zone = zoneByCity.get(sample.city);
    if (!zone) throw new Error(`Missing zone for ${sample.city}`);
    let subtotal = 0;
    const items = sample.items.map((item) => {
      const variant = variantsBySku.get(item.sku);
      if (!variant) throw new Error(`Missing variant ${item.sku}`);
      const lineTotal = round2(variant.price * item.quantity);
      subtotal = round2(subtotal + lineTotal);
      return {
        variantId: variant.id,
        productNameEn: variant.productNameEn,
        productNameAr: variant.productNameAr,
        variantLabelEn: variant.labelEn,
        variantLabelAr: variant.labelAr,
        sku: variant.sku,
        unitPrice: variant.price,
        quantity: item.quantity,
        lineTotal,
        imageUrl: variant.imageUrl,
      };
    });

    let discountAmount = 0;
    if (sample.couponCode === 'WELCOME10') discountAmount = round2(Math.min(25, subtotal * 0.1));
    const shippingFee = zone.freeAbove !== null && subtotal >= zone.freeAbove ? 0 : zone.fee;
    const total = round2(Math.max(0, subtotal - discountAmount + shippingFee));
    const createdAt = hoursAgo(sample.createdHoursAgo);

    const statusSteps: Array<{ status: string; offsetHours: number; note: string }> = [];
    if (sample.status === 'CANCELLED') {
      statusSteps.push({ status: 'NEW', offsetHours: 0, note: 'Order placed and awaiting confirmation' });
      statusSteps.push({
        status: 'CANCELLED',
        offsetHours: Math.min(3, sample.createdHoursAgo * 0.2),
        note: 'Customer requested cancellation before dispatch',
      });
    } else {
      statusSteps.push({ status: 'NEW', offsetHours: 0, note: 'Order placed and awaiting confirmation' });
      if (['PROCESSING', 'SHIPPED', 'DELIVERED'].includes(sample.status)) {
        statusSteps.push({
          status: 'PROCESSING',
          offsetHours: Math.min(12, sample.createdHoursAgo * 0.2),
          note: 'Payment verified and items picked from the Cairo fulfilment hub',
        });
      }
      if (['SHIPPED', 'DELIVERED'].includes(sample.status)) {
        statusSteps.push({
          status: 'SHIPPED',
          offsetHours: sample.createdHoursAgo * 0.55,
          note: 'Handed to the courier and on the way',
        });
      }
      if (sample.status === 'DELIVERED') {
        statusSteps.push({
          status: 'DELIVERED',
          offsetHours: sample.createdHoursAgo * 0.88,
          note: 'Delivered and signed for',
        });
      }
    }
    const history = statusSteps.map((step) => ({
      status: step.status,
      at: new Date(createdAt.getTime() + step.offsetHours * 60 * 60 * 1000).toISOString(),
      note: step.note,
      actor: 'system',
    }));

    await prisma.order.create({
      data: {
        orderNumber: sample.orderNumber,
        userId: sample.attachCustomer ? demoCustomer.id : null,
        customerName: sample.customerName,
        customerEmail: sample.customerEmail,
        customerPhone: sample.customerPhone,
        addressLine: sample.addressLine,
        city: sample.city,
        zoneId: zone.id,
        shippingFee,
        subtotal,
        discountAmount,
        couponCode: sample.couponCode ?? null,
        total,
        paymentMethod: sample.paymentMethod,
        paymentReference: sample.paymentReference ?? null,
        status: sample.status,
        notes: sample.notes ?? null,
        statusHistoryJson: JSON.stringify(history),
        createdAt,
        updatedAt: new Date(createdAt.getTime() + sample.createdHoursAgo * 0.1 * 60 * 60 * 1000),
        items: { create: items },
      },
    });
  }

  // 190 days of storefront traffic and conversion funnel data.
  const rng = mulberry32(20261225);
  const today = new Date();
  const trafficRows: Array<{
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
  }> = [];
  for (let daysBack = 189; daysBack >= 0; daysBack -= 1) {
    const date = addDays(today, -daysBack);
    const step = 189 - daysBack;
    const growth = 1 + step * 0.00115;
    const dow = date.getDay(); // 5 = Friday, 6 = Saturday
    const weekdayFactor = dow === 5 || dow === 6 ? 1.07 : dow === 1 ? 0.95 : 1;
    const seasonal = 1 + Math.sin(step * 0.27) * 0.035;
    const sessions = Math.round((1120 * growth * weekdayFactor * seasonal) + (rng() - 0.5) * 150);

    const organicShare = 0.42 + (rng() - 0.5) * 0.05;
    const paidShare = 0.23 + (rng() - 0.5) * 0.04;
    const socialShare = 0.13 + (rng() - 0.5) * 0.04;
    const referralShare = 0.08 + (rng() - 0.5) * 0.02;
    const directShare = Math.max(0.05, 1 - organicShare - paidShare - socialShare - referralShare);
    const organic = Math.round(sessions * organicShare);
    const paid = Math.round(sessions * paidShare);
    const social = Math.round(sessions * socialShare);
    const referral = Math.round(sessions * referralShare);
    const direct = Math.max(0, sessions - organic - paid - social - referral);

    const productViews = Math.round(sessions * (0.55 + rng() * 0.07));
    const addToCart = Math.round(productViews * (0.24 + rng() * 0.05));
    // A recent mobile checkout regression creates the conversion drop surfaced in diagnostics.
    const checkoutRate = (0.33 + rng() * 0.05) * (daysBack <= 3 ? 0.7 : 1);
    const checkoutStarts = Math.round(addToCart * checkoutRate);
    const purchases = Math.max(1, Math.round(checkoutStarts * (0.52 + rng() * 0.1)));
    const aov = 72 + rng() * 22;
    const revenue = round2(purchases * aov);
    const profit = round2(revenue * (0.36 + rng() * 0.06));
    const returns = Math.round(purchases * (0.022 + rng() * 0.024));

    trafficRows.push({
      date: localDateKey(date),
      sessions,
      organic,
      paid,
      social,
      direct,
      referral,
      productViews,
      addToCart,
      checkoutStarts,
      purchases,
      revenue,
      profit,
      returns,
    });
  }
  await prisma.trafficDaily.createMany({ data: trafficRows });

  await prisma.anomalyAlert.createMany({
    data: [
      {
        severity: 'CRITICAL',
        category: 'TRAFFIC',
        titleEn: 'Mobile conversion dropped 32% vs 7-day baseline',
        titleAr: 'انخفض التحويل على الجوال 32% مقارنة بمتوسط 7 أيام',
        metricLabel: 'Conversion rate',
        metricValue: '3.40% → 2.31%',
        deltaText: '−32.0%',
        rootCauseEn: 'Mobile checkout latency rose +800 ms after the latest storefront release.',
        rootCauseAr: 'ارتفع زمن استجابة الدفع على الجوال 800 مللي ثانية بعد آخر تحديث للمتجر.',
        windowLabel: 'Last 4 days',
        sparklineJson: JSON.stringify([3.42, 3.38, 3.45, 3.31, 3.2, 2.95, 2.78, 2.64, 2.51, 2.42, 2.36, 2.31]),
        status: 'OPEN',
      },
      {
        severity: 'CRITICAL',
        category: 'INVENTORY',
        titleEn: 'AeroPulse ANC (Pearl White) has 2 days of stock cover',
        titleAr: 'سماعة أيروبالس (أبيض لؤلؤي) تكفي لمدة يومين فقط',
        metricLabel: 'Days of supply',
        metricValue: '8 units · 2 DoS',
        deltaText: '↓ 6 days',
        rootCauseEn: 'Demand rose 18% month-over-month while the reorder cadence stayed flat.',
        rootCauseAr: 'ارتفع الطلب 18% شهريًا بينما بقي معدل إعادة الطلب ثابتًا.',
        windowLabel: 'Live · 14 min ago',
        sparklineJson: JSON.stringify([42, 39, 35, 31, 27, 24, 20, 17, 14, 11, 9, 8]),
        status: 'OPEN',
      },
      {
        severity: 'WARNING',
        category: 'TRAFFIC',
        titleEn: 'Paid search ROAS fell to 1.8× (target 3.2×)',
        titleAr: 'انخفض العائد على إعلانات البحث المدفوعة إلى 1.8× (المستهدف 3.2×)',
        metricLabel: 'Blended ROAS',
        metricValue: '1.8× vs 3.2×',
        deltaText: '−43.8%',
        rootCauseEn: 'Broad-match keywords burned budget on low-intent queries.',
        rootCauseAr: 'استهلكت الكلمات المفتاحية العامة الميزانية في عمليات بحث منخفضة النية.',
        windowLabel: 'Last 7 days',
        sparklineJson: JSON.stringify([3.1, 3.0, 2.9, 2.8, 2.6, 2.4, 2.3, 2.2, 2.05, 1.95, 1.86, 1.8]),
        status: 'OPEN',
      },
      {
        severity: 'WARNING',
        category: 'INVENTORY',
        titleEn: 'StudioWave Walnut sell-through sits at 6%',
        titleAr: 'معدل بيع ستوديوويف خشب الجوز عند 6% فقط',
        metricLabel: 'Sell-through',
        metricValue: '6% of 56 units',
        deltaText: 'Cash tied up · $8.4k',
        rootCauseEn: 'Off-season demand and a price point $60 above the core headphone range.',
        rootCauseAr: 'ضعف الطلب خارج الموسم وسعر أعلى بـ 60 دولارًا من فئة السماعات الأساسية.',
        windowLabel: 'Last 30 days',
        sparklineJson: JSON.stringify([14, 13, 12, 11, 10, 10, 9, 8, 8, 7, 7, 6]),
        status: 'OPEN',
      },
      {
        severity: 'INFO',
        category: 'SALES',
        titleEn: 'Smart Home attach rate reached a new high of 35%',
        titleAr: 'وصل معدل إضافة أجهزة المنزل الذكي إلى مستوى جديد 35%',
        metricLabel: 'Attach rate',
        metricValue: '35% (+4 pts)',
        deltaText: '+12.9%',
        rootCauseEn: 'The Smart Home bundle card outperformed its forecast by 27%.',
        rootCauseAr: 'تفوقت بطاقة حزمة المنزل الذكي على التوقعات بنسبة 27%.',
        windowLabel: 'June',
        sparklineJson: JSON.stringify([27, 28, 28, 29, 30, 31, 31, 32, 33, 34, 34, 35]),
        status: 'OPEN',
      },
      {
        severity: 'WARNING',
        category: 'REFUNDS',
        titleEn: 'Refund requests for Chrono S2 rose above the 30-day baseline',
        titleAr: 'ارتفعت طلبات استرداد ساعة كرونو S2 فوق متوسط 30 يومًا',
        metricLabel: 'Refund rate',
        metricValue: '3.8% vs 2.1%',
        deltaText: '+1.7 pts',
        rootCauseEn: 'A small batch of Rose Gold straps arrived with scuffed clasps.',
        rootCauseAr: 'دفعة صغيرة من أحزمة الذهب الوردي وصلت بأبازيم مخدوشة.',
        windowLabel: 'Last 10 days',
        sparklineJson: JSON.stringify([2.1, 2.0, 2.2, 2.3, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6, 3.7, 3.8]),
        status: 'ACKNOWLEDGED',
      },
    ],
  });

  await prisma.opsSuggestion.createMany({
    data: [
      {
        priority: 'P1',
        category: 'INVENTORY',
        titleEn: 'Expedite restock of AeroPulse ANC (Pearl White)',
        titleAr: 'تسريع إعادة تخزين أيروبالس (أبيض لؤلؤي)',
        detailEn: 'Only 8 units remain — roughly 2 days of cover. Apply to add 60 units to the open replenishment order.',
        detailAr: 'تبقى 8 وحدات فقط — تغطية يومين تقريبًا. طبّق الاقتراح لإضافة 60 وحدة إلى أمر التوريد.',
        impactLabel: '+$4.8k protected revenue',
        effortLabel: 'Low effort',
        targetSku: 'HD-APX-WHT',
        actionStatus: 'PENDING',
      },
      {
        priority: 'P1',
        category: 'TRAFFIC',
        titleEn: 'Fix mobile checkout latency on the cart → payment step',
        titleAr: 'إصلاح بطء الدفع على الجوال بين السلة والدفع',
        detailEn: 'The cart step is the largest funnel leak (−65%). Reducing interaction latency below 200 ms should recover 6–9% of checkout starts.',
        detailAr: 'خطوة السلة هي أكبر تسرب في المسار (−65%). خفض زمن الاستجابة دون 200 مللي ثانية قد يستعيد 6–9% من بدايات الدفع.',
        impactLabel: '+6–9% conversion',
        effortLabel: 'Medium effort',
        actionStatus: 'PENDING',
      },
      {
        priority: 'P2',
        category: 'PRICING',
        titleEn: 'Bundle Chrono S2 with AeroBuds Pro 2 for a $199 combo',
        titleAr: 'اجمع كرونو S2 مع أيروبادز برو 2 بحزمة بسعر 199 دولارًا',
        detailEn: 'Both products over-index with the same 25–34 age group. A bundle lifts AOV and moves the Rose Gold watch stock.',
        detailAr: 'كلا المنتجين يستهدفان الفئة العمرية 25–34. الحزمة ترفع متوسط الطلب وتحرك مخزون الساعة الذهب الوردي.',
        impactLabel: '+12% average order value',
        effortLabel: 'Low effort',
        actionStatus: 'PENDING',
      },
      {
        priority: 'P2',
        category: 'RETENTION',
        titleEn: 'Trigger a win-back offer for 90-day dormant buyers',
        titleAr: 'إطلاق عرض استرجاع للمشترين غير النشطين منذ 90 يومًا',
        detailEn: '1,240 customers bought accessories but not a hero device. A $15 accessory credit is projected to convert 4.2%.',
        detailAr: 'اشترى 1,240 عميلًا ملحقات دون جهاز رئيسي. رصيد 15 دولارًا للملحقات يُتوقع أن يحقق تحويلًا بنسبة 4.2%.',
        impactLabel: '+$7.1k repeat revenue',
        effortLabel: 'Low effort',
        actionStatus: 'PENDING',
      },
    ],
  });

  // Order numbers above are stable demo identifiers, so log them for the activity feed.
  await prisma.order.updateMany({ where: { orderNumber: 'HD-1001' }, data: { userId: demoCustomer.id } });

  await prisma.activityLog.createMany({
    data: [
      {
        type: 'ALERT',
        messageEn: 'Alert escalated: HD-APX-WHT reached critical stock cover (2 days)',
        messageAr: 'تم تصعيد التنبيه: وصل HD-APX-WHT إلى تغطية مخزون حرجة (يومان)',
        actor: 'System',
        createdAt: hoursAgo(0.25),
      },
      {
        type: 'INVENTORY',
        messageEn: 'Chrono S2 Rose Gold · 42 mm dropped below its reorder point',
        messageAr: 'انخفضت كرونو S2 ذهب وردي · 42 مم دون نقطة إعادة الطلب',
        actor: 'System',
        createdAt: hoursAgo(0.9),
      },
      {
        type: 'OPS',
        messageEn: `Layla Mansour applied "Pause broad-match search terms"`,
        messageAr: 'طبّقت ليلى منصور اقتراح "إيقاف مصطلحات البحث العامة"',
        actor: 'Layla Mansour',
        createdAt: hoursAgo(2.1),
      },
      {
        type: 'ORDER',
        messageEn: 'Order HD-1011 placed via InstaPay · $199.00',
        messageAr: 'تم إنشاء الطلب HD-1011 عبر إنستاباي · 199.00 دولارًا',
        actor: 'Storefront',
        createdAt: hoursAgo(2.2),
      },
      {
        type: 'TRAFFIC',
        messageEn: 'Checkout latency probe flagged +812 ms on mobile',
        messageAr: 'رصد مستشعر أداء الدفع تأخرًا +812 مللي ثانية على الجوال',
        actor: 'Monitoring',
        createdAt: hoursAgo(3.4),
      },
      {
        type: 'ORDER',
        messageEn: 'Order HD-1007 delivered in Cairo · signed by customer',
        messageAr: 'تم توصيل الطلب HD-1007 في القاهرة · بتوقيع العميل',
        actor: 'Courier',
        createdAt: hoursAgo(7.2),
      },
      {
        type: 'SALES',
        messageEn: 'Smart Home bundle crossed 35% attach rate',
        messageAr: 'تجاوزت حزمة المنزل الذكي معدل الإضافة 35%',
        actor: 'Analytics',
        createdAt: hoursAgo(11),
      },
      {
        type: 'SYSTEM',
        messageEn: 'Demo dataset refreshed · 16 products, 5 categories, 6 cities',
        messageAr: 'تم تحديث بيانات العرض · 16 منتجًا و5 فئات و6 مدن',
        actor: 'System',
        createdAt: hoursAgo(20),
      },
    ],
  });

  console.log(
    `[seed] Seeded ${await prisma.category.count()} categories, ${await prisma.product.count()} products, ${await prisma.productVariant.count()} variants, ${await prisma.order.count()} orders, ${await prisma.trafficDaily.count()} traffic days.`
  );
  console.log(`[seed] Demo admin: ${admin.email} / Admin123! · customer: ${demoCustomer.email} / Demo1234!`);
  return { seeded: true, products: await prisma.product.count() };
}

if (require.main === module) {
  seedDatabase({ force: process.env.SEED_FORCE === 'true' })
    .then(() => prisma.$disconnect())
    .catch(async (error) => {
      console.error('[seed] failed', error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
