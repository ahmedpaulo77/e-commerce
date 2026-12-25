import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  CircleAlert,
  Download,
  GripVertical,
  Info,
  ListPlus,
  Loader2,
  PackageCheck,
  Printer,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { Anomaly, DashboardStats, Kpi, LowStockRow, Suggestion } from '../types';
import { useLang, type TranslationKey } from '../i18n';
import { useToast } from '../context/ToastContext';
import { IsoRingChart } from '../components/admin/IsoRingChart';
import { KpiCard } from '../components/admin/KpiCard';
import {
  cn,
  formatDelta,
  formatMoney,
  formatNumber,
  formatPercent,
  monthLabel,
  shortDate,
  timeAgo,
} from '../lib/format';

const RANGE_OPTIONS = [7, 30, 90] as const;
const KPI_ORDER_KEY = 'hd_kpi_order_v1';
const KPI_TONES: Record<string, string> = {
  orders: 'cobalt',
  aov: 'violet',
  conversionRate: 'amber',
  revenue: 'emerald',
  lowStockItems: 'coral',
  returnRate: 'sky',
};
const FUNNEL_LABEL_KEYS: Record<string, TranslationKey> = {
  sessions: 'funnelSessions',
  productViews: 'funnelProductViews',
  addToCart: 'funnelAddToCart',
  checkoutStarts: 'funnelCheckoutStarts',
  purchases: 'funnelPurchases',
};
const SOURCE_LABEL_KEYS: Record<string, TranslationKey> = {
  organic: 'sourceOrganic',
  paid: 'sourcePaid',
  social: 'sourceSocial',
  direct: 'sourceDirect',
  referral: 'sourceReferral',
};
const ANOMALY_CATEGORY_KEYS: Record<string, TranslationKey> = {
  TRAFFIC: 'catTraffic',
  INVENTORY: 'catInventory',
  SALES: 'catSales',
  REFUNDS: 'catRefunds',
};
const SUGGESTION_CATEGORY_KEYS: Record<string, TranslationKey> = {
  INVENTORY: 'catInventory',
  TRAFFIC: 'catTraffic',
  PRICING: 'catPricing',
  RETENTION: 'catRetention',
};

function loadKpiOrder(): string[] {
  try {
    const raw = window.localStorage.getItem(KPI_ORDER_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function Sparkline({
  values,
  color,
  width = 96,
  height = 38,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const data = values.length > 1 ? values : [0, ...values];
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pad = 4;
  const step = (width - pad * 2) / (data.length - 1);
  const points = data.map((value, index) => ({
    x: pad + index * step,
    y: pad + (1 - (value - min) / span) * (height - pad * 2),
  }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="anomaly-spark" aria-hidden="true">
      <path d={`${line} L${width - pad},${height} L${pad},${height} Z`} fill={color} opacity="0.1" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="2.8" fill={color} />
    </svg>
  );
}

interface TrafficTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: { date?: string; sessions?: number; purchases?: number; conversion?: number } }>;
  label?: string;
  lang: 'en' | 'ar';
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

function TrafficTooltip({ active, payload, label, lang, t }: TrafficTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>{label ? shortDate(label, lang) : '—'}</strong>
      <span>
        <i style={{ background: '#2563EB' }} /> {t('funnelSessions')} <b>{formatNumber(point?.sessions ?? 0)}</b>
      </span>
      <span>
        <i style={{ background: '#10B981' }} /> {t('funnelPurchases')} <b>{formatNumber(point?.purchases ?? 0)}</b>
      </span>
      <span>
        <i style={{ background: '#F59E0B' }} /> {t('kpiConversion')} <b>{(point?.conversion ?? 0).toFixed(2)}%</b>
      </span>
    </div>
  );
}

function exportCsv(stats: DashboardStats) {
  const rows: string[][] = [];
  const push = (...cells: Array<string | number>) => rows.push(cells.map((cell) => `"${String(cell).replace(/"/g, '""')}"`));
  push('HeliData Tech — Merchant Operations Report');
  push('Range', `Last ${stats.rangeDays} days`, 'Generated', stats.generatedAt);
  push('');
  push('Hero metrics');
  push('Total sales', stats.hero.totalSales, 'Net profit', stats.hero.netProfit, 'Net margin %', stats.hero.profitMargin);
  push('Orders', stats.hero.transactions, 'AOV', stats.hero.averageOrderValue, 'Target', stats.hero.target, 'Achievement %', stats.hero.achievement);
  push('');
  push('KPIs');
  push('Key', 'Value', 'Delta %', 'Format');
  for (const kpi of stats.kpis) push(kpi.key, kpi.value, kpi.delta, kpi.format);
  push('');
  push('Traffic sources');
  push('Source', 'Sessions', 'Share %');
  for (const source of stats.traffic.sources) push(source.key, source.value, source.share);
  push('');
  push('Funnel');
  push('Step', 'Users', 'Share of sessions %', 'Step drop %');
  for (const step of stats.traffic.funnel) push(step.key, step.value, step.shareOfSessions, step.stepDropPct);
  push('');
  push('Low stock');
  push('Product', 'SKU', 'Stock', 'Threshold', 'Reorder qty', 'Days cover', 'Status');
  for (const row of stats.inventory.lowStock) {
    push(row.productNameEn, row.sku, row.stock, row.lowStockThreshold, row.reorderQty, row.daysOfSupply, row.status);
  }
  push('');
  push('Top products');
  push('Product', 'SKU', 'Units', 'Revenue', 'Growth %');
  for (const product of stats.topProducts) push(product.nameEn, product.sku, product.units, product.revenue, product.growth);
  push('');
  push('Anomalies');
  push('Severity', 'Category', 'Title', 'Metric', 'Delta', 'Status');
  for (const anomaly of stats.anomalies) {
    push(anomaly.severity, anomaly.category, anomaly.titleEn, anomaly.metricValue, anomaly.deltaText, anomaly.status);
  }

  const csv = `\uFEFF${rows.map((row) => row.join(',')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `helidata-report-${stats.rangeDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function AdminDashboard() {
  const { t, pick, lang } = useLang();
  const toast = useToast();

  const [range, setRange] = useState<number>(30);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [kpiOrder, setKpiOrder] = useState<string[]>(loadKpiOrder);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [suggestionBusy, setSuggestionBusy] = useState<string | null>(null);
  const [anomalyBusy, setAnomalyBusy] = useState<string | null>(null);
  const refreshRef = useRef(0);

  useEffect(() => {
    let active = true;
    if (!stats) setLoading(true);
    else setRefreshing(true);
    setError(false);
    api
      .get<DashboardStats>(`/admin/analytics/stats?days=${range}`)
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        if (stats) toast.error(t('dashError'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, reloadToken]);

  useEffect(() => {
    if (!stats) return;
    setKpiOrder((prev) => {
      const keys = stats.kpis.map((kpi) => kpi.key);
      const kept = prev.filter((key) => keys.includes(key));
      const missing = keys.filter((key) => !kept.includes(key));
      if (kept.length === prev.length && missing.length === 0) return prev;
      return [...kept, ...missing];
    });
  }, [stats]);

  useEffect(() => {
    if (kpiOrder.length) {
      try {
        window.localStorage.setItem(KPI_ORDER_KEY, JSON.stringify(kpiOrder));
      } catch {
        // Ignore storage quota / privacy-mode errors.
      }
    }
  }, [kpiOrder]);

  const orderedKpis = useMemo<Kpi[]>(() => {
    if (!stats) return [];
    const byKey = new Map(stats.kpis.map((kpi) => [kpi.key, kpi]));
    const ordered = kpiOrder.map((key) => byKey.get(key)).filter((kpi): kpi is Kpi => Boolean(kpi));
    for (const kpi of stats.kpis) {
      if (!ordered.some((item) => item.key === kpi.key)) ordered.push(kpi);
    }
    return ordered;
  }, [stats, kpiOrder]);

  const refresh = () => {
    refreshRef.current += 1;
    setReloadToken((token) => token + 1);
  };

  const handleKpiDrop = (targetIndex: number) => {
    if (!dragKey) return;
    const targetKey = orderedKpis[targetIndex]?.key;
    if (!targetKey || targetKey === dragKey) {
      setDragKey(null);
      setOverKey(null);
      return;
    }
    const base = orderedKpis.map((kpi) => kpi.key);
    const sourceIndex = base.indexOf(dragKey);
    if (sourceIndex < 0) return;
    [base[sourceIndex], base[targetIndex]] = [base[targetIndex], base[sourceIndex]];
    setKpiOrder(base);
    setDragKey(null);
    setOverKey(null);
  };

  const handleRestock = async (row: LowStockRow) => {
    setRestockingId(row.id);
    try {
      const res = await api.post<{ added: number }>(`/admin/products/variants/${row.id}/restock`, {});
      toast.success(t('restocked', { qty: res.added, sku: row.sku }));
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setRestockingId(null);
    }
  };

  const handleSuggestion = async (suggestion: Suggestion, actionStatus: Suggestion['actionStatus']) => {
    setSuggestionBusy(suggestion.id);
    try {
      const res = await api.patch<{ suggestion: Suggestion; restocked: { sku: string; quantity: number } | null }>(
        `/admin/analytics/suggestions/${suggestion.id}`,
        { actionStatus }
      );
      setStats((prev) =>
        prev
          ? {
              ...prev,
              suggestions: prev.suggestions.map((item) => (item.id === suggestion.id ? res.suggestion : item)),
            }
          : prev
      );
      if (actionStatus === 'APPLIED') toast.success(t('suggestionAppliedToast'));
      else if (actionStatus === 'TASK_CREATED') toast.success(t('suggestionTaskToast'));
      else if (actionStatus === 'DISMISSED') toast.info(t('suggestionDismissToast'));
      if (res.restocked) refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setSuggestionBusy(null);
    }
  };

  const handleAnomaly = async (anomaly: Anomaly, status: Anomaly['status']) => {
    setAnomalyBusy(anomaly.id);
    try {
      const res = await api.patch<{ anomaly: Omit<Anomaly, 'sparkline'> }>(`/admin/analytics/anomalies/${anomaly.id}`, {
        status,
      });
      setStats((prev) =>
        prev
          ? {
              ...prev,
              anomalies: prev.anomalies.map((item) =>
                item.id === anomaly.id ? { ...item, ...res.anomaly, sparkline: item.sparkline } : item
              ),
            }
          : prev
      );
      toast.success(pick('Alert updated.', 'تم تحديث التنبيه.'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setAnomalyBusy(null);
    }
  };

  if (loading && !stats) {
    return (
      <div className="admin-dashboard">
        <div className="dash-skeleton-head">
          <span className="skeleton skeleton-line w-30 tall" />
          <span className="skeleton skeleton-line w-50" />
        </div>
        <div className="dash-skeleton-hero">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
        <div className="dash-skeleton-kpis">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton skeleton-kpi" />
          ))}
        </div>
        <div className="dash-skeleton-grid">
          <div className="skeleton skeleton-card tall" />
          <div className="skeleton skeleton-card tall" />
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="admin-dashboard">
        <div className="empty-panel tall">
          <span className="empty-orb coral">
            <AlertTriangle size={30} />
          </span>
          <h2>{t('dashError')}</h2>
          <p>{t('errorGeneric')}</p>
          <button type="button" className="btn btn-primary" onClick={refresh}>
            <RefreshCcw size={16} /> {t('retry')}
          </button>
        </div>
      </div>
    );
  }

  if (!stats) return null;

  const { hero, traffic, inventory, anomalies, suggestions, topProducts, activities, ring, monthly } = stats;

  const maxDailyRevenue = Math.max(...traffic.daily.map((day) => day.revenue), 1);
  const monthlyGradient = (() => {
    if (!monthly.length) return 'conic-gradient(var(--border) 0% 100%)';
    let cursor = 0;
    const stops = monthly.map((month) => {
      const start = cursor;
      cursor += month.share;
      return `${month.color} ${start}% ${cursor}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  })();
  const latestMonth = monthly[monthly.length - 1];
  const maxFunnel = traffic.funnel[0]?.value || 1;

  return (
    <div className={cn('admin-dashboard', refreshing && 'is-refreshing')}>
      <div className="admin-page-head">
        <div>
          <span className="eyebrow">{t('dashKicker', { days: range })}</span>
          <h1>{t('dashProfitTitle')}</h1>
        </div>
        <div className="admin-head-actions">
          <div className="range-switch" role="group" aria-label={t('adminPeriod', { days: range })}>
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={cn(range === option && 'is-active')}
                onClick={() => setRange(option)}
              >
                {t(option === 7 ? 'adminDays7' : option === 30 ? 'adminDays30' : 'adminDays90')}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-glass btn-sm" onClick={() => exportCsv(stats)}>
            <Download size={15} /> {t('exportCsv')}
          </button>
          <button type="button" className="btn btn-glass btn-sm" onClick={() => window.print()}>
            <Printer size={15} /> {t('printReport')}
          </button>
          <button
            type="button"
            className="icon-btn ghost"
            onClick={refresh}
            aria-label={t('retry')}
            title={t('tableTabularNote')}
          >
            <RefreshCcw size={17} className={refreshing ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      <section className="dash-hero-row">
        <article className="glass-card hero-profit-card">
          <div className="hero-profit-head">
            <div>
              <span className="eyebrow">{t('dashProfitTitle')}</span>
              <span className="live-pill">
                <i /> {t('adminLive')}
              </span>
            </div>
            <span className={cn('delta-badge', hero.profitDelta >= 0 ? 'is-good' : 'is-bad')}>
              {hero.profitDelta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {formatDelta(hero.profitDelta)}
            </span>
          </div>

          <span className="hero-profit-label">{t('dashNetProfit')}</span>
          <div className="hero-profit-value">{formatMoney(hero.netProfit)}</div>

          <div className="hero-sales-line">
            <span>{t('dashTotalSales')}</span>
            <strong>{formatMoney(hero.totalSales)}</strong>
            <i />
            <span>
              {t('dashMargin')} <b>{formatPercent(hero.profitMargin)}</b>
            </span>
          </div>

          <div className="profit-mini-bars" aria-hidden="true">
            {traffic.daily.slice(-18).map((day) => (
              <span
                key={day.date}
                style={{ height: `${Math.max(10, (day.revenue / maxDailyRevenue) * 100)}%` }}
                title={`${shortDate(day.date, lang)} · ${formatMoney(day.revenue)}`}
              />
            ))}
          </div>

          <div className="hero-profit-foot">
            <div>
              <small>{t('dashTransactions', { count: formatNumber(hero.transactions) })}</small>
              <strong>
                {t('dashAovLabel')} · {formatMoney(hero.averageOrderValue)}
              </strong>
            </div>
            <Link to="/admin/orders" className="text-link">
              {t('adminOrders')} <ArrowRight size={14} className="flip-rtl" />
            </Link>
          </div>
        </article>

        <article className="glass-card hero-ring-card">
          <div className="ring-card-head">
            <div>
              <span className="eyebrow">{t('isoTotal')}</span>
              <h2>{pick('Revenue by collection', 'الإيراد حسب المجموعة')}</h2>
            </div>
            <span className="ring-hint">
              <GripVertical size={14} /> {t('isoHint')}
            </span>
          </div>

          <IsoRingChart data={ring} />

          <div className="iso-legend">
            {ring.map((slice) => (
              <div key={slice.key} className="iso-legend-item">
                <span className="iso-legend-dot" style={{ background: slice.color }} />
                <div>
                  <strong>{pick(slice.nameEn, slice.nameAr)}</strong>
                  <small>
                    {formatPercent(slice.share)} · {formatMoney(slice.value, { compact: true })}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </article>

        <div className="hero-side-stack">
          <article className="glass-card goal-card">
            <div className="mini-card-head">
              <span className="eyebrow">{t('dashGoal')}</span>
              <span className="goal-target">{formatMoney(hero.target, { compact: true, decimals: false })}</span>
            </div>
            <div className="goal-value">
              {hero.achievement.toFixed(1)}
              <small>%</small>
            </div>
            <span className="goal-sub">{t('dashAchieved')}</span>
            <div className="goal-bar">
              <span style={{ width: `${Math.max(4, Math.min(100, hero.achievement))}%` }} />
            </div>
            <div className="goal-ends">
              <span>{formatMoney(0, { compact: true })}</span>
              <span>{formatMoney(hero.target, { compact: true, decimals: false })}</span>
            </div>
          </article>

          <article className="glass-card monthly-card">
            <div className="mini-card-head">
              <span className="eyebrow">{t('monthlyTitle')}</span>
              <span className="monthly-period">
                {monthly.length ? `${monthLabel(monthly[0].month, lang)} – ${monthLabel(latestMonth.month, lang)}` : '—'}
              </span>
            </div>
            {monthly.length === 0 ? (
              <p className="monthly-empty">{t('monthlyNoData')}</p>
            ) : (
              <div className="monthly-body">
                <div className="monthly-donut-wrap">
                  <div className="monthly-donut" style={{ background: monthlyGradient }}>
                    <div className="monthly-donut-hole">
                      <strong>{latestMonth.share.toFixed(0)}%</strong>
                      <small>{monthLabel(latestMonth.month, lang)}</small>
                    </div>
                  </div>
                </div>
                <div className="monthly-list">
                  {[...monthly].reverse().map((month) => (
                    <div key={month.month} className="monthly-row">
                      <span className="monthly-dot" style={{ background: month.color }} />
                      <div>
                        <strong>{monthLabel(month.month, lang)}</strong>
                        <small>{formatMoney(month.revenue, { compact: true })}</small>
                      </div>
                      <span className="tabular">{formatPercent(month.share, 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        </div>
      </section>

      <section className="kpi-section">
        <div className="kpi-strip-head">
          <span className="eyebrow">{pick('Key metrics', 'المؤشرات الرئيسية')}</span>
          <span className="kpi-drag-note">
            <GripVertical size={14} /> {t('kpiDragHint')}
          </span>
        </div>
        <div className="kpi-grid">
          {orderedKpis.map((kpi, index) => (
            <KpiCard
              key={kpi.key}
              kpi={kpi}
              index={index}
              tone={KPI_TONES[kpi.key] ?? 'cobalt'}
              dragging={dragKey === kpi.key}
              dragOver={overKey === kpi.key && dragKey !== kpi.key}
              onDragStart={(i) => {
                const key = orderedKpis[i]?.key ?? null;
                setDragKey(key);
                setOverKey(key);
              }}
              onDragEnter={(i) => {
                const key = orderedKpis[i]?.key ?? null;
                if (key && key !== dragKey) setOverKey(key);
              }}
              onDragEnd={() => {
                setDragKey(null);
                setOverKey(null);
              }}
              onDrop={handleKpiDrop}
            />
          ))}
        </div>
      </section>

      <section className="dash-grid-three">
        <article className="glass-card traffic-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">{t('adminData')}</span>
              <h2>{t('trafficTitle')}</h2>
              <p>{t('trafficSubtitle', { sessions: formatNumber(traffic.totals.sessions), days: range })}</p>
            </div>
            <span className="head-icon tone-cobalt">
              <Sparkles size={17} />
            </span>
          </div>

          <div className="traffic-chart">
            <ResponsiveContainer width="100%" height={144}>
              <AreaChart data={traffic.daily} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="traffic-area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => shortDate(value, lang)}
                  tick={{ fontSize: 10, fill: 'var(--muted)' }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                />
                <RechartsTooltip content={<TrafficTooltip lang={lang} t={t} />} cursor={{ stroke: 'var(--border-strong)', strokeDasharray: '3 3' }} />
                <Area
                  type="monotone"
                  dataKey="sessions"
                  stroke="#2563EB"
                  strokeWidth={2.4}
                  fill="url(#traffic-area-fill)"
                  activeDot={{ r: 4, fill: '#2563EB', stroke: '#fff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="traffic-sources">
            <h3>{t('trafficSources')}</h3>
            <div className="source-list">
              {traffic.sources.map((source) => (
                <div key={source.key} className="source-row">
                  <span className="source-label">
                    <i style={{ background: source.color }} />
                    {t(SOURCE_LABEL_KEYS[source.key] ?? 'sourceDirect')}
                  </span>
                  <span className="source-bar">
                    <span style={{ width: `${Math.min(100, source.share)}%`, background: source.color }} />
                  </span>
                  <strong className="tabular">{formatPercent(source.share, 0)}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="funnel-block">
            <h3>{t('conversionFunnel')}</h3>
            <div className="funnel-list">
              {traffic.funnel.map((step, index) => (
                <div key={step.key} className="funnel-row">
                  <span className="funnel-label">{t(FUNNEL_LABEL_KEYS[step.key] ?? 'funnelSessions')}</span>
                  <span className="funnel-bar">
                    <span
                      style={{
                        width: `${Math.max(index === 0 ? 100 : 5, (step.value / maxFunnel) * 100)}%`,
                        opacity: 1 - index * 0.12,
                      }}
                    />
                  </span>
                  <span className="funnel-value tabular">{formatNumber(step.value)}</span>
                  <span className={cn('funnel-drop tabular', index === 0 ? 'is-base' : step.stepDropPct >= 50 ? 'is-heavy' : '')}>
                    {index === 0 ? '100%' : `−${step.stepDropPct.toFixed(0)}%`}
                  </span>
                </div>
              ))}
            </div>
            <div className="drop-callout">
              <AlertTriangle size={15} />
              <span>
                {t('biggestDrop')}:{' '}
                <strong>
                  {t('biggestDropText', {
                    from: t(FUNNEL_LABEL_KEYS[traffic.biggestDrop.from] ?? 'funnelAddToCart'),
                    to: t(FUNNEL_LABEL_KEYS[traffic.biggestDrop.to] ?? 'funnelCheckoutStarts'),
                    pct: traffic.biggestDrop.dropPct.toFixed(0),
                  })}
                </strong>
              </span>
            </div>
          </div>
        </article>

        <article className="glass-card inventory-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">{t('adminLive')}</span>
              <h2>{t('inventoryTitle')}</h2>
              <p>{t('inventorySubtitle', { count: inventory.tiles.totalSkus })}</p>
            </div>
            <span className="head-icon tone-emerald">
              <Boxes size={17} />
            </span>
          </div>

          <div className="inventory-tiles">
            <div className="inventory-tile tone-emerald">
              <span>
                <PackageCheck size={17} />
              </span>
              <strong className="tabular">{inventory.tiles.inStock}</strong>
              <small>{t('tileInStock')}</small>
            </div>
            <div className="inventory-tile tone-amber">
              <span>
                <AlertTriangle size={17} />
              </span>
              <strong className="tabular">{inventory.tiles.lowStock}</strong>
              <small>{t('tileLowStock')}</small>
            </div>
            <div className="inventory-tile tone-coral">
              <span>
                <CircleAlert size={17} />
              </span>
              <strong className="tabular">{inventory.tiles.outOfStock}</strong>
              <small>{t('tileOutOfStock')}</small>
            </div>
            <div className="inventory-tile tone-cobalt">
              <span>
                <Boxes size={17} />
              </span>
              <strong className="tabular">{inventory.tiles.totalSkus}</strong>
              <small>{t('tileTotalSkus')}</small>
            </div>
          </div>

          <div className="inventory-table-head">
            <h3>{t('reorderQueue')}</h3>
            <Link to="/admin/products" className="text-link">
              {t('adminProducts')} <ArrowRight size={13} className="flip-rtl" />
            </Link>
          </div>

          {inventory.lowStock.length === 0 ? (
            <div className="inventory-empty">
              <ShieldCheck size={22} />
              <span>{t('noLowStock')}</span>
            </div>
          ) : (
            <div className="table-scroll inventory-table-scroll">
              <table className="data-table compact inventory-table">
                <thead>
                  <tr>
                    <th>{t('colProduct')}</th>
                    <th className="num">{t('colOnHand')}</th>
                    <th className="num">{t('colDays')}</th>
                    <th>{t('colStatus')}</th>
                    <th>{t('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.lowStock.slice(0, 7).map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="table-product">
                          <strong>{pick(row.productNameEn, row.productNameAr)}</strong>
                          <small>
                            <bdi>{row.sku}</bdi> · {pick(row.variantLabelEn, row.variantLabelAr)}
                          </small>
                        </div>
                      </td>
                      <td className="num tabular">
                        <strong>{row.stock}</strong>
                      </td>
                      <td className="num tabular">{row.daysOfSupply}d</td>
                      <td>
                        <span className={`priority-pill ${row.status === 'OUT' || row.status === 'CRITICAL' ? 'tone-coral' : 'tone-amber'}`}>
                          {row.status === 'OUT' ? t('statusOut') : row.status === 'CRITICAL' ? t('statusCritical') : t('statusLow')}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          onClick={() => void handleRestock(row)}
                          disabled={restockingId === row.id}
                          title={`+${row.reorderQty} · ${row.sku}`}
                        >
                          {restockingId === row.id ? (
                            <Loader2 size={13} className="spin" />
                          ) : (
                            <RefreshCcw size={13} />
                          )}
                          +{row.reorderQty}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="glass-card suggestions-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">{t('suggestionsSubtitle')}</span>
              <h2>{t('suggestionsTitle')}</h2>
            </div>
            <span className="head-icon tone-violet">
              <Sparkles size={17} />
            </span>
          </div>

          <div className="suggestion-list">
            {suggestions.map((suggestion) => {
              const busy = suggestionBusy === suggestion.id;
              const statusMeta: Record<string, { label: string; className: string }> = {
                APPLIED: { label: t('suggestionApplied'), className: 'tone-emerald' },
                TASK_CREATED: { label: t('suggestionTaskCreated'), className: 'tone-cobalt' },
                DISMISSED: { label: t('suggestionDismissed'), className: 'tone-muted' },
              };
              const handled = statusMeta[suggestion.actionStatus];
              return (
                <div key={suggestion.id} className={cn('suggestion-item', handled && 'is-handled')}>
                  <div className="suggestion-top">
                    <span className={cn('priority-pill', suggestion.priority === 'P1' ? 'tone-coral' : 'tone-amber')}>
                      {suggestion.priority}
                    </span>
                    <span className="suggestion-category">
                      {t(SUGGESTION_CATEGORY_KEYS[suggestion.category] ?? 'catInventory')}
                    </span>
                    {suggestion.targetSku && <code className="suggestion-sku">{suggestion.targetSku}</code>}
                  </div>
                  <h3>{pick(suggestion.titleEn, suggestion.titleAr)}</h3>
                  <p>{pick(suggestion.detailEn, suggestion.detailAr)}</p>
                  <div className="suggestion-meta">
                    <span className="impact-pill">
                      <TrendingUp size={13} /> {suggestion.impactLabel}
                    </span>
                    <small>
                      {t('suggestionEffort')}: {suggestion.effortLabel}
                    </small>
                  </div>
                  {handled ? (
                    <span className={`handled-pill ${handled.className}`}>
                      <Check size={14} /> {handled.label}
                    </span>
                  ) : (
                    <div className="suggestion-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        disabled={busy}
                        onClick={() => void handleSuggestion(suggestion, 'APPLIED')}
                      >
                        {busy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                        {t('suggestionApply')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-xs"
                        disabled={busy}
                        onClick={() => void handleSuggestion(suggestion, 'TASK_CREATED')}
                      >
                        <ListPlus size={13} /> {t('suggestionTask')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        disabled={busy}
                        onClick={() => void handleSuggestion(suggestion, 'DISMISSED')}
                      >
                        <X size={13} /> {t('suggestionDismiss')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="dash-grid-two">
        <article className="glass-card anomalies-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">{t('anomaliesSubtitle', { count: anomalies.length })}</span>
              <h2>{t('anomaliesTitle')}</h2>
            </div>
            <span className="head-icon tone-coral">
              <AlertTriangle size={17} />
            </span>
          </div>

          {anomalies.length === 0 ? (
            <div className="inventory-empty">
              <ShieldCheck size={22} />
              <span>{t('anomalyNoItems')}</span>
            </div>
          ) : (
            <div className="anomaly-list">
              {anomalies.map((anomaly) => {
                const tone = anomaly.severity === 'CRITICAL' ? 'coral' : anomaly.severity === 'WARNING' ? 'amber' : 'cobalt';
                const color = anomaly.severity === 'CRITICAL' ? '#F43F5E' : anomaly.severity === 'WARNING' ? '#F59E0B' : '#2563EB';
                const severityLabel =
                  anomaly.severity === 'CRITICAL'
                    ? t('anomalyCritical')
                    : anomaly.severity === 'WARNING'
                      ? t('anomalyWarning')
                      : t('anomalyInfo');
                const busy = anomalyBusy === anomaly.id;
                const nextStatus = anomaly.status === 'OPEN' ? 'ACKNOWLEDGED' : anomaly.status === 'ACKNOWLEDGED' ? 'RESOLVED' : null;
                return (
                  <div key={anomaly.id} className={cn('anomaly-item', `tone-${tone}`, anomaly.status === 'RESOLVED' && 'is-resolved')}>
                    <div className="anomaly-body">
                      <div className="anomaly-tags">
                        <span className={`priority-pill tone-${tone}`}>
                          {anomaly.severity === 'INFO' ? <Info size={12} /> : <AlertTriangle size={12} />}
                          {severityLabel}
                        </span>
                        <span className="anomaly-category">
                          {t(ANOMALY_CATEGORY_KEYS[anomaly.category] ?? 'catTraffic')}
                        </span>
                        <span className="anomaly-metric">{anomaly.metricLabel}</span>
                        <span className="anomaly-window">{anomaly.windowLabel}</span>
                      </div>
                      <h3>{pick(anomaly.titleEn, anomaly.titleAr)}</h3>
                      <div className="anomaly-values">
                        <strong>{anomaly.metricValue}</strong>
                        <span className={cn('anomaly-delta', anomaly.deltaText.includes('+') ? 'up' : 'down')}>
                          {anomaly.deltaText}
                        </span>
                      </div>
                      <p>
                        <b>{t('anomalyRootCause')}:</b> {pick(anomaly.rootCauseEn, anomaly.rootCauseAr)}
                      </p>
                    </div>
                    <div className="anomaly-aside">
                      <Sparkline values={anomaly.sparkline} color={color} />
                      {anomaly.status === 'RESOLVED' ? (
                        <span className="handled-pill tone-emerald">
                          <Check size={13} /> {t('anomalyResolved')}
                        </span>
                      ) : nextStatus ? (
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          disabled={busy}
                          onClick={() => void handleAnomaly(anomaly, nextStatus)}
                        >
                          {busy ? <Loader2 size={13} className="spin" /> : nextStatus === 'ACKNOWLEDGED' ? <Check size={13} /> : <ShieldCheck size={13} />}
                          {nextStatus === 'ACKNOWLEDGED' ? t('anomalyAck') : t('anomalyResolve')}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <div className="dash-side-stack">
          <article className="glass-card top-products-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">{t('topProductsSubtitle')}</span>
                <h2>{t('topProductsTitle')}</h2>
              </div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => exportCsv(stats)}>
                <Download size={14} /> {t('exportCsv')}
              </button>
            </div>

            <div className="table-scroll">
              <table className="data-table compact top-products-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('colProduct')}</th>
                    <th className="num">{t('colUnits')}</th>
                    <th className="num">{t('colRevenue')}</th>
                    <th className="num">{t('colGrowth')}</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((product, index) => (
                    <tr key={product.id}>
                      <td className="rank-cell tabular">{String(index + 1).padStart(2, '0')}</td>
                      <td>
                        <div className="top-product-cell">
                          <span className="top-product-thumb">
                            <img src={product.imageUrl} alt="" loading="lazy" />
                          </span>
                          <div className="table-product">
                            <Link to={`/product/${product.slug}`}>{pick(product.nameEn, product.nameAr)}</Link>
                            <small>
                              <bdi>{product.sku}</bdi>
                            </small>
                          </div>
                        </div>
                      </td>
                      <td className="num tabular">{formatNumber(product.units)}</td>
                      <td className="num tabular">
                        <strong>{formatMoney(product.revenue, { decimals: false })}</strong>
                      </td>
                      <td className="num tabular">
                        <span className={cn('growth-pill', product.growth >= 0 ? 'is-good' : 'is-bad')}>
                          {product.growth >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                          {formatDelta(product.growth)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="glass-card activity-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">{t('adminLive')}</span>
                <h2>{t('activityTitle')}</h2>
              </div>
              <span className="head-icon tone-sky">
                <Info size={17} />
              </span>
            </div>
            {activities.length === 0 ? (
              <p className="activity-empty">{t('activityEmpty')}</p>
            ) : (
              <div className="activity-list">
                {activities.map((activity) => {
                  const tone =
                    activity.type === 'ALERT'
                      ? 'coral'
                      : activity.type === 'ORDER'
                        ? 'emerald'
                        : activity.type === 'INVENTORY'
                          ? 'amber'
                          : activity.type === 'OPS'
                            ? 'violet'
                            : 'cobalt';
                  return (
                    <div key={activity.id} className="activity-row">
                      <span className={`activity-dot tone-${tone}`} />
                      <div>
                        <p>{pick(activity.messageEn, activity.messageAr)}</p>
                        <small>
                          {activity.actor} · {timeAgo(activity.createdAt, lang)}
                        </small>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
