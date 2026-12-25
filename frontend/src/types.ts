export type Lang = 'en' | 'ar';

export interface Category {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  imageUrl: string;
  icon: string;
  sortOrder: number;
  _count?: { products: number };
}

export interface Variant {
  id: string;
  productId: string;
  sku: string;
  labelEn: string;
  labelAr: string;
  colorNameEn: string;
  colorNameAr: string;
  colorHex: string;
  capacity: string | null;
  wattage: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  lowStockThreshold: number;
  reorderQty: number;
  daysOfSupply: number;
  soldCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Spec {
  labelEn: string;
  labelAr: string;
  valueEn: string;
  valueAr: string;
}

export interface Product {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  brand: string;
  warrantyMonths: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  gallery: string[];
  specs: Spec[];
  categoryId: string;
  category: {
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    icon: string;
  };
  variants: Variant[];
  priceMin: number;
  priceMax: number;
  compareAtPrice: number | null;
  discountPercent: number;
  totalStock: number;
  totalSold: number;
  inStock: boolean;
  variantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductMeta {
  brands: string[];
  priceMin: number;
  priceMax: number;
  totalProducts: number;
}

export interface ShippingZone {
  id: string;
  cityEn: string;
  cityAr: string;
  regionEn: string;
  regionAr: string;
  fee: number;
  freeAbove: number | null;
  etaDays: string;
  isActive: boolean;
  sortOrder: number;
  _count?: { orders: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface Coupon {
  id: string;
  code: string;
  descriptionEn: string;
  descriptionAr: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  minOrderAmount: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  productNameEn: string;
  productNameAr: string;
  variantLabelEn: string;
  variantLabelAr: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  imageUrl: string;
}

export type OrderStatus = 'NEW' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type PaymentMethod = 'COD' | 'BANK_TRANSFER' | 'INSTAPAY';

export interface StatusEvent {
  status: OrderStatus;
  at: string;
  note?: string;
  actor?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  zoneId: string | null;
  zone?: Partial<ShippingZone> | null;
  shippingFee: number;
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  total: number;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  status: OrderStatus;
  notes: string | null;
  statusHistory: StatusEvent[];
  items: OrderItem[];
  itemCount?: number;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; email: string; name: string } | null;
}

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'ADMIN' | 'CUSTOMER' | string;
  createdAt: string;
}

export interface AuthSession {
  accessToken: string;
  user: User;
}

export interface Kpi {
  key: 'orders' | 'aov' | 'conversionRate' | 'revenue' | 'lowStockItems' | 'returnRate' | string;
  value: number;
  format: 'int' | 'currency' | 'percent';
  delta: number;
  goodWhen: 'up' | 'down';
  sparkline: number[];
}

export interface RingSlice {
  key: string;
  nameEn: string;
  nameAr: string;
  value: number;
  share: number;
  color: string;
}

export interface MonthlyPoint {
  month: string;
  revenue: number;
  profit: number;
  orders: number;
  share: number;
  color: string;
}

export interface FunnelStep {
  key: string;
  value: number;
  shareOfSessions: number;
  stepDropPct: number;
}

export interface LowStockRow {
  id: string;
  productId: string;
  productNameEn: string;
  productNameAr: string;
  categoryEn: string;
  categoryAr: string;
  variantLabelEn: string;
  variantLabelAr: string;
  sku: string;
  stock: number;
  lowStockThreshold: number;
  reorderQty: number;
  daysOfSupply: number;
  status: 'OUT' | 'CRITICAL' | 'LOW';
}

export interface TopProduct {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  imageUrl: string;
  categoryEn: string;
  categoryAr: string;
  sku: string;
  units: number;
  revenue: number;
  growth: number;
}

export interface Anomaly {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  category: 'TRAFFIC' | 'INVENTORY' | 'SALES' | 'REFUNDS' | string;
  titleEn: string;
  titleAr: string;
  metricLabel: string;
  metricValue: string;
  deltaText: string;
  rootCauseEn: string;
  rootCauseAr: string;
  windowLabel: string;
  sparkline: number[];
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
  updatedAt: string;
}

export interface Suggestion {
  id: string;
  priority: 'P1' | 'P2' | string;
  category: string;
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
  impactLabel: string;
  effortLabel: string;
  targetSku: string | null;
  actionStatus: 'PENDING' | 'APPLIED' | 'TASK_CREATED' | 'DISMISSED';
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  type: string;
  messageEn: string;
  messageAr: string;
  actor: string;
  createdAt: string;
}

export interface DashboardStats {
  rangeDays: number;
  generatedAt: string;
  hero: {
    totalSales: number;
    netProfit: number;
    profitMargin: number;
    salesDelta: number;
    profitDelta: number;
    target: number;
    achievement: number;
    transactions: number;
    averageOrderValue: number;
  };
  kpis: Kpi[];
  ring: RingSlice[];
  monthly: MonthlyPoint[];
  traffic: {
    totals: {
      sessions: number;
      productViews: number;
      addToCart: number;
      checkoutStarts: number;
      purchases: number;
    };
    sources: Array<{ key: string; value: number; share: number; color: string }>;
    funnel: FunnelStep[];
    biggestDrop: { from: string; to: string; dropPct: number };
    daily: Array<{ date: string; sessions: number; purchases: number; revenue: number; conversion: number }>;
  };
  inventory: {
    tiles: { inStock: number; lowStock: number; outOfStock: number; totalSkus: number };
    lowStock: LowStockRow[];
  };
  anomalies: Anomaly[];
  suggestions: Suggestion[];
  topProducts: TopProduct[];
  activities: Activity[];
  period: { from: string; to: string; previousFrom: string; previousTo: string };
}

export interface AppConfig {
  storeName: string;
  currency: string;
  demoMode: boolean;
  country: string;
}

export interface CartItem {
  variantId: string;
  productId: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  variantLabelEn: string;
  variantLabelAr: string;
  colorHex: string;
  imageUrl: string;
  price: number;
  compareAtPrice: number | null;
  sku: string;
  stock: number;
  quantity: number;
}

export interface ProductPayload {
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  brand: string;
  categoryId: string;
  warrantyMonths: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  gallery: string[];
  specs: Spec[];
  variants: Array<{
    id?: string;
    sku?: string;
    labelEn: string;
    labelAr: string;
    colorNameEn: string;
    colorNameAr: string;
    colorHex: string;
    capacity: string | null;
    wattage: string | null;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    lowStockThreshold: number;
    reorderQty: number;
    daysOfSupply: number;
  }>;
}
