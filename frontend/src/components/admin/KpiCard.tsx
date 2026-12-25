import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { GripVertical, TrendingDown, TrendingUp } from 'lucide-react';
import type { Kpi } from '../../types';
import { useLang } from '../../i18n';
import type { TranslationKey } from '../../i18n';
import { cn, formatDelta, formatMoney, formatNumber } from '../../lib/format';

interface KpiCardProps {
  kpi: Kpi;
  index: number;
  tone: string;
  dragging: boolean;
  dragOver: boolean;
  onDragStart: (index: number) => void;
  onDragEnter: (index: number) => void;
  onDragEnd: () => void;
  onDrop: (index: number) => void;
}

const LABEL_KEYS: Record<string, { label: TranslationKey; hint: TranslationKey }> = {
  orders: { label: 'kpiOrders', hint: 'kpiOrdersHint' },
  aov: { label: 'kpiAov', hint: 'kpiAovHint' },
  conversionRate: { label: 'kpiConversion', hint: 'kpiConversionHint' },
  revenue: { label: 'kpiRevenue', hint: 'kpiRevenueHint' },
  lowStockItems: { label: 'kpiLowStock', hint: 'kpiLowStockHint' },
  returnRate: { label: 'kpiReturnRate', hint: 'kpiReturnRateHint' },
};

function formatKpi(value: number, format: Kpi['format']): string {
  if (format === 'currency') {
    if (value >= 100000) return formatMoney(value, { compact: true });
    return formatMoney(value, { decimals: false });
  }
  if (format === 'percent') return `${value.toFixed(2)}%`;
  return formatNumber(Math.round(value));
}

export function KpiCard({
  kpi,
  index,
  tone,
  dragging,
  dragOver,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onDrop,
}: KpiCardProps) {
  const { t } = useLang();
  const [display, setDisplay] = useState(0);
  const previousRef = useRef(0);

  useEffect(() => {
    let raf = 0;
    const from = previousRef.current;
    const start = performance.now();
    const duration = 950;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (kpi.value - from) * eased;
      setDisplay(next);
      previousRef.current = next;
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [kpi.value]);

  const spark = useMemo(() => {
    const values = kpi.sparkline.length > 1 ? kpi.sparkline : [0, kpi.value];
    const width = 132;
    const height = 44;
    const pad = 4;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const step = (width - pad * 2) / (values.length - 1);
    const points = values.map((value, i) => ({
      x: pad + i * step,
      y: pad + (1 - (value - min) / span) * (height - pad * 2),
    }));
    const line = points.map((point, i) => `${i === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
    const area = `${line} L${(width - pad).toFixed(1)},${height} L${pad},${height} Z`;
    return { line, area, last: points[points.length - 1], width, height };
  }, [kpi.sparkline, kpi.value]);

  const meta = LABEL_KEYS[kpi.key] ?? { label: 'kpiRevenue', hint: 'kpiRevenueHint' };
  const improving = kpi.goodWhen === 'down' ? kpi.delta <= 0 : kpi.delta >= 0;
  const flat = Math.abs(kpi.delta) < 0.05;
  const TrendIcon = kpi.delta >= 0 ? TrendingUp : TrendingDown;
  const gradientId = `kpi-spark-${kpi.key}`;

  const handleDragStart = (event: DragEvent<HTMLElement>) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    onDragStart(index);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    onDrop(index);
  };

  return (
    <article
      className={cn('kpi-card', `tone-${tone}`, dragging && 'is-dragging', dragOver && 'is-drag-over')}
      draggable
      onDragStart={handleDragStart}
      onDragEnter={(event) => {
        event.preventDefault();
        onDragEnter(index);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDrop={handleDrop}
      onDragEnd={onDragEnd}
      aria-label={`${t(meta.label)} — ${formatKpi(kpi.value, kpi.format)}`}
    >
      <div className="kpi-head">
        <div>
          <span className="kpi-label">{t(meta.label)}</span>
          <small className="kpi-hint">{t(meta.hint)}</small>
        </div>
        <span className="kpi-grip" title={t('kpiDragHint')}>
          <GripVertical size={16} />
        </span>
      </div>

      <div className="kpi-value tabular">{formatKpi(display, kpi.format)}</div>

      <div className="kpi-foot">
        <span className={cn('kpi-delta', flat ? 'is-flat' : improving ? 'is-good' : 'is-bad')}>
          <TrendIcon size={14} className={cn('flip-rtl')} />
          {formatDelta(kpi.delta)}
        </span>
        <small>{t('kpiVsPrev')}</small>
      </div>

      <div className="kpi-spark" aria-hidden="true">
        <svg viewBox={`0 0 ${spark.width} ${spark.height}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.26" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={spark.area} fill={`url(#${gradientId})`} />
          <path d={spark.line} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <circle cx={spark.last.x} cy={spark.last.y} r="3.2" fill="#fff" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      </div>
    </article>
  );
}
