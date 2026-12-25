import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, X } from 'lucide-react';
import type { RingSlice } from '../../types';
import { useLang } from '../../i18n';
import { cn, formatMoney, formatPercent } from '../../lib/format';

interface IsoRingChartProps {
  data: RingSlice[];
  height?: number;
}

interface Projected {
  x: number;
  y: number;
}

interface SliceGeometry {
  index: number;
  slice: RingSlice;
  midY: number;
  outerWall: string;
  innerWall: string;
  radialStart: string;
  radialEnd: string;
  top: string;
  wallColor: string;
  innerColor: string;
  radialColor: string;
  lightColor: string;
  darkColor: string;
}

const VB_W = 560;
const VB_H = 380;
const CX = 280;
const CY = 176;
const R_OUTER = 148;
const R_INNER = 86;
const THICKNESS = 28;
const TILT = 0.56;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shade(hex: string, percent: number): string {
  const [r, g, b] = hexToRgb(hex);
  const target = percent < 0 ? 0 : 255;
  const p = Math.min(1, Math.abs(percent));
  const mix = (channel: number) => Math.round(channel + (target - channel) * p);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function project(angle: number, radius: number, z: number): Projected {
  return {
    x: CX + Math.cos(angle) * radius,
    y: CY + Math.sin(angle) * radius * TILT - z,
  };
}

function arcPoints(angleA: number, angleB: number, radius: number, z: number, steps = 22): Projected[] {
  return Array.from({ length: steps + 1 }, (_, i) => project(angleA + ((angleB - angleA) * i) / steps, radius, z));
}

function pathOf(points: Projected[], close = false): string {
  return (
    points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
      .join(' ') + (close ? ' Z' : '')
  );
}

function buildGeometry(data: RingSlice[]): SliceGeometry[] {
  const valid = data.filter((item) => item.share > 0 && item.value >= 0);
  if (!valid.length) return [];
  const totalShare = valid.reduce((sum, item) => sum + item.share, 0) || 100;
  let cursor = -Math.PI / 2 + 0.08;
  const gap = 0.028;

  return valid.map((slice, index) => {
    const sweep = (slice.share / totalShare) * Math.PI * 2;
    const a0 = cursor + gap / 2;
    const a1 = cursor + sweep - gap / 2;
    const mid = (a0 + a1) / 2;
    cursor += sweep;

    const outerTop = arcPoints(a0, a1, R_OUTER, THICKNESS);
    const outerBottom = arcPoints(a0, a1, R_OUTER, 0);
    const innerTop = arcPoints(a0, a1, R_INNER, THICKNESS);
    const innerBottom = arcPoints(a0, a1, R_INNER, 0);

    const topPath =
      pathOf(outerTop) +
      ' ' +
      pathOf([...innerTop].reverse()).replace(/^M/, 'L') +
      ' Z';

    const outerWall =
      pathOf(outerTop) +
      ' ' +
      pathOf([...outerBottom].reverse()).replace(/^M/, 'L') +
      ' Z';

    const innerWall =
      pathOf(innerTop) +
      ' ' +
      pathOf([...innerBottom].reverse()).replace(/^M/, 'L') +
      ' Z';

    const radialFace = (angle: number) =>
      pathOf(
        [
          project(angle, R_OUTER, THICKNESS),
          project(angle, R_INNER, THICKNESS),
          project(angle, R_INNER, 0),
          project(angle, R_OUTER, 0),
        ],
        true
      );

    return {
      index,
      slice,
      midY: project(mid, R_OUTER, THICKNESS).y,
      outerWall,
      innerWall,
      radialStart: radialFace(a0),
      radialEnd: radialFace(a1),
      top: topPath,
      wallColor: shade(slice.color, -0.34),
      innerColor: shade(slice.color, -0.48),
      radialColor: shade(slice.color, -0.2),
      lightColor: shade(slice.color, 0.28),
      darkColor: shade(slice.color, -0.12),
    };
  });
}

export function IsoRingChart({ data, height }: IsoRingChartProps) {
  const { pick, t } = useLang();
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  const [active, setActive] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [tipPos, setTipPos] = useState({ x: 16, y: 16 });

  const geometry = useMemo(() => buildGeometry(data), [data]);
  const totalValue = useMemo(() => data.reduce((sum, item) => sum + item.value, 0), [data]);

  // Draw back-to-front; the lifted slice is always rendered last so it sits on top.
  const ordered = useMemo(() => {
    const sorted = [...geometry].sort((a, b) => a.midY - b.midY);
    if (active === null) return sorted;
    const hovered = sorted.find((item) => item.index === active);
    if (!hovered) return sorted;
    return [...sorted.filter((item) => item.index !== active), hovered];
  }, [geometry, active]);

  const setTooltipFromPointer = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxX = Math.max(8, rect.width - 236);
    const maxY = Math.max(8, rect.height - 154);
    setTipPos({
      x: clamp(clientX - rect.left + 16, 8, maxX),
      y: clamp(clientY - rect.top - 12, 8, maxY),
    });
  };

  const handleSliceEnter = (index: number, event: ReactPointerEvent<SVGGElement>) => {
    setActive(index);
    if (!pinned) setTooltipFromPointer(event.clientX, event.clientY);
  };

  const handleSliceMove = (index: number, event: ReactPointerEvent<SVGGElement>) => {
    setActive(index);
    if (!pinned && !dragging) setTooltipFromPointer(event.clientX, event.clientY);
  };

  const handleTipPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.preventDefault();
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      dx: event.clientX - rect.left - tipPos.x,
      dy: event.clientY - rect.top - tipPos.y,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleTipPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragRef.current) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxX = Math.max(8, rect.width - 236);
    const maxY = Math.max(8, rect.height - 154);
    setTipPos({
      x: clamp(event.clientX - rect.left - dragRef.current.dx, 8, maxX),
      y: clamp(event.clientY - rect.top - dragRef.current.dy, 8, maxY),
    });
  };

  const handleTipPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    setDragging(false);
    dragRef.current = null;
    setPinned(true);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released by the browser.
    }
  };

  const closeTooltip = () => {
    setPinned(false);
    setActive(null);
    setDragging(false);
  };

  const activeSlice = active !== null ? data[active] : null;

  if (!geometry.length) {
    return <div className="iso-empty">{t('monthlyNoData')}</div>;
  }

  return (
    <div
      ref={wrapRef}
      className={cn('iso-chart', active !== null && 'has-active')}
      style={height ? { height } : undefined}
      onPointerLeave={() => {
        if (!pinned && !dragging) setActive(null);
      }}
    >
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="iso-svg" role="img" aria-label={t('isoTotal')}>
        <defs>
          <filter id="iso-shadow" x="-30%" y="-30%" width="160%" height="180%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <filter id="iso-soft-shadow" x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#162033" floodOpacity="0.18" />
          </filter>
          {geometry.map((item) => (
            <linearGradient
              key={`grad-${item.index}`}
              id={`iso-grad-${item.index}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={item.lightColor} />
              <stop offset="52%" stopColor={item.slice.color} />
              <stop offset="100%" stopColor={item.darkColor} />
            </linearGradient>
          ))}
          <radialGradient id="iso-floor-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#7C3AED" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx={CX} cy={CY + 26} rx={R_OUTER + 28} ry={(R_OUTER + 20) * TILT} fill="url(#iso-floor-glow)" />
        <ellipse
          cx={CX + 8}
          cy={CY + THICKNESS + 16}
          rx={R_OUTER - 8}
          ry={(R_OUTER - 16) * TILT}
          fill="#162033"
          opacity="0.22"
          filter="url(#iso-shadow)"
        />

        {ordered.map((item) => {
          const isActive = active === item.index;
          return (
            <g
              key={item.slice.key}
              className={cn('iso-slice', isActive && 'is-active', active !== null && !isActive && 'is-muted')}
              style={{ ['--slice-color' as string]: item.slice.color }}
              onPointerEnter={(event) => handleSliceEnter(item.index, event)}
              onPointerMove={(event) => handleSliceMove(item.index, event)}
            >
              <path d={item.innerWall} fill={item.innerColor} opacity="0.94" />
              <path d={item.radialStart} fill={item.radialColor} />
              <path d={item.radialEnd} fill={item.radialColor} />
              <path d={item.outerWall} fill={item.wallColor} filter="url(#iso-soft-shadow)" />
              <path d={item.top} fill={`url(#iso-grad-${item.index})`} stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
              {/* Bright leading edge adds a crisp glass-like bevel on the isometric top face. */}
              <path
                d={item.top}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="2.4"
                strokeDasharray="3 190"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>

      <div className="iso-center" aria-hidden="true">
        <small>{t('isoCenterLabel')}</small>
        <strong>{formatMoney(totalValue, { compact: true })}</strong>
        <span>{t('isoTotal')}</span>
      </div>

      {activeSlice && active !== null && (
        <div
          className={cn('iso-tooltip', dragging && 'is-dragging', pinned && 'is-pinned')}
          style={{ left: tipPos.x, top: tipPos.y }}
          onPointerDown={handleTipPointerDown}
          onPointerMove={handleTipPointerMove}
          onPointerUp={handleTipPointerUp}
          onPointerCancel={handleTipPointerUp}
          onClick={(event) => event.stopPropagation()}
          role="status"
        >
          <div className="iso-tooltip-head">
            <span className="iso-tooltip-swatch" style={{ background: activeSlice.color }} />
            <strong>{pick(activeSlice.nameEn, activeSlice.nameAr)}</strong>
            <GripVertical size={15} className="iso-drag-icon" aria-hidden="true" />
            <button type="button" className="iso-tooltip-close" onClick={closeTooltip} aria-label={t('close')}>
              <X size={13} />
            </button>
          </div>
          <div className="iso-tooltip-value">
            <span>{t('isoRevenue')}</span>
            <strong>{formatMoney(activeSlice.value)}</strong>
          </div>
          <div className="iso-tooltip-bar">
            <span style={{ width: `${Math.min(100, activeSlice.share)}%`, background: activeSlice.color }} />
          </div>
          <div className="iso-tooltip-foot">
            <span>{t('isoShare')}</span>
            <strong>{formatPercent(activeSlice.share)}</strong>
          </div>
          <small className="iso-tooltip-hint">{t('isoHint')}</small>
        </div>
      )}
    </div>
  );
}
