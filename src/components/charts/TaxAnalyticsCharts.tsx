import { useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatCurrency } from '@/src/lib/currency';
import type { CurrencyCode } from '@/src/types';

/* -------------------------------------------------------------------------- */
/* Shared Types                                                               */
/* -------------------------------------------------------------------------- */

export type BadgeTone = 'favorable' | 'adverse' | 'review';
export type LineTimeframe = '7D' | '30D' | '12M' | '1M' | '6M' | 'YTD' | '1Y' | 'ALL';

export interface SparklineKpiItem {
  id: string;
  label: string;
  value: string;
  subtext: string;
  deltaLabel: string;
  tone: BadgeTone;
  points: number[];
  strokeColor?: string;
}

export interface DoughnutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  note?: string;
}

export interface FunnelStage {
  id: string;
  label: string;
  value: number;
  retentionPct: number;
  subtext?: string;
  color: string;
}

export interface ColumnDatum {
  id: string;
  label: string;
  primary: number;
  secondary?: number;
  highlight?: boolean;
  sublabel?: string;
}

export interface RankedBarDatum {
  id: string;
  label: string;
  value: number;
  meta?: string;
  highlight?: boolean;
  displayValue?: string;
}

export interface LineDatum {
  label: string;
  primary: number;
  secondary?: number;
}

/* -------------------------------------------------------------------------- */
/* Helper: Badge Tone Classes                                                 */
/* -------------------------------------------------------------------------- */

function getToneStyle(tone: BadgeTone): { bg: string; text: string; stroke: string } {
  if (tone === 'favorable') {
    return {
      bg: 'bg-[#CCFF33] border-transparent',
      text: 'text-[#111418]',
      stroke: 'var(--text-primary)',
    };
  }
  if (tone === 'adverse') {
    return {
      bg: 'bg-[var(--accent-danger-soft)] border-transparent',
      text: 'text-[var(--accent-danger)]',
      stroke: 'var(--accent-danger)',
    };
  }
  return {
    bg: 'bg-[var(--bg-panel-subtle)] border-transparent',
    text: 'text-[var(--text-primary)]',
    stroke: 'var(--text-secondary)',
  };
}

function buildSparklinePath(points: number[], width: number, height: number): string {
  if (points.length < 2) {
    return `M 0 ${height / 2} L ${width} ${height / 2}`;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const padY = 3;
  return points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * width;
      const y = height - padY - ((p - min) / range) * (height - padY * 2);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

/* -------------------------------------------------------------------------- */
/* 1. Trend / Sparkline + Delta Cards                                         */
/* -------------------------------------------------------------------------- */

export function SparklineKpiStrip({ items }: { items: SparklineKpiItem[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item) => {
        const tone = getToneStyle(item.tone);
        const path = buildSparklinePath(item.points, 64, 24);
        const stroke = item.strokeColor || tone.stroke;
        return (
          <div
            key={item.id}
            className="noryva-card noryva-card-lift p-4 flex flex-col justify-between gap-2 min-w-0 overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)] leading-tight truncate min-w-0 flex-1">
                {item.label}
              </p>
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums whitespace-nowrap shrink-0 ${tone.bg} ${tone.text}`}
              >
                {item.tone === 'favorable' ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : item.tone === 'adverse' ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {item.deltaLabel}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)] leading-tight truncate">
                  {item.value}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                  {item.subtext}
                </p>
              </div>
              <svg
                width={64}
                height={24}
                viewBox="0 0 64 24"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d={path}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Doughnut Chart (68% inner cutout, center KPI, hairline gaps)            */
/* -------------------------------------------------------------------------- */

export function DoughnutAllocationChart({
  title,
  subtitle,
  segments,
  currency,
  centerLabel,
  centerValue,
}: {
  title: string;
  subtitle: string;
  segments: DoughnutSegment[];
  currency: CurrencyCode | '';
  centerLabel: string;
  centerValue: number;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const nonZero = segments.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);

  // Geometry: viewBox 0 0 160 160, radius 62, strokeWidth 20 -> inner = 52, outer = 72 (~72% cutout)
  const r = 62;
  const circumference = 2 * Math.PI * r;
  let cumulative = 0;

  const activeSegment = hoveredId ? nonZero.find((s) => s.id === hoveredId) : null;
  const displayLabel = activeSegment ? activeSegment.label : centerLabel;
  const displayAmount = activeSegment ? activeSegment.value : centerValue;
  const displayPct =
    activeSegment && total > 0 ? `${((activeSegment.value / total) * 100).toFixed(1)}%` : null;

  return (
    <div className="noryva-card noryva-card-lift p-5 flex flex-col gap-3 min-w-0">
      <div>
        <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
      </div>

      <div className="flex flex-col xl:flex-row items-center gap-4 min-w-0">
        <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" role="img" aria-label={title}>
            <circle
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="19"
              opacity="0.35"
            />
            {total > 0 &&
              nonZero.map((seg) => {
                const frac = seg.value / total;
                const dashLen = frac * circumference;
                const offset = -cumulative * circumference;
                cumulative += frac;
                const isActive = hoveredId === seg.id;
                return (
                  <circle
                    key={seg.id}
                    cx="80"
                    cy="80"
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? 22 : 19}
                    strokeDasharray={`${Math.max(0, dashLen)} ${circumference}`}
                    strokeDashoffset={offset}
                    className="transition-all duration-150 cursor-pointer"
                    opacity={hoveredId && !isActive ? 0.45 : 1}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                );
              })}
            {/* Hairline gap dividers rendered in panel background color */}
            {total > 0 &&
              nonZero.length > 1 &&
              (() => {
                let acc = 0;
                return nonZero.map((seg) => {
                  const angle = acc * 360;
                  acc += seg.value / total;
                  const rad = (angle * Math.PI) / 180;
                  const x1 = 80 + Math.cos(rad) * 49;
                  const y1 = 80 + Math.sin(rad) * 49;
                  const x2 = 80 + Math.cos(rad) * 75;
                  const y2 = 80 + Math.sin(rad) * 75;
                  return (
                    <line
                      key={`gap-${seg.id}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="var(--bg-panel)"
                      strokeWidth="2.2"
                      pointerEvents="none"
                    />
                  );
                });
              })()}
          </svg>

          {/* Center KPI Callout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-7 pointer-events-none">
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)] truncate max-w-[84px]">
              {displayLabel}
            </span>
            <span className="font-display text-[13px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5 leading-tight truncate max-w-[92px]">
              {formatCurrency(displayAmount, currency, { compact: Math.abs(displayAmount) >= 1_000_000 })}
            </span>
            {displayPct && (
              <span className="text-[10px] font-semibold tabular-nums text-[var(--accent-cobalt)] mt-0.5">
                {displayPct}
              </span>
            )}
          </div>
        </div>

        {/* Legend */}
        <ul className="w-full space-y-2 min-w-0">
          {segments.map((seg) => {
            const pct = total > 0 ? (seg.value / total) * 100 : 0;
            const isHovered = hoveredId === seg.id;
            return (
              <li
                key={seg.id}
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  isHovered ? 'bg-[var(--bg-panel-subtle)]' : 'hover:bg-[var(--bg-panel-subtle)]/60'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="text-[var(--text-primary)] font-medium truncate">{seg.label}</span>
                </span>
                <span className="tabular-nums text-right shrink-0">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCurrency(seg.value, currency, { compact: Math.abs(seg.value) >= 1_000_000 })}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] ml-1.5">
                    {pct.toFixed(1)}%
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Funnel / "Tunnel" Chart (Tapered Horizontal Stages)                     */
/* -------------------------------------------------------------------------- */

export function FunnelWaterfallChart({
  title,
  subtitle,
  stages,
  currency,
}: {
  title: string;
  subtitle: string;
  stages: FunnelStage[];
  currency: CurrencyCode | '';
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const maxVal = Math.max(1, ...stages.map((s) => s.value));

  return (
    <div className="noryva-card noryva-card-lift p-5 flex flex-col gap-3 min-w-0">
      <div>
        <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
      </div>

      <div className="space-y-2 min-w-0">
        {stages.map((stage, idx) => {
          const widthPct = Math.max(18, Math.min(100, (stage.value / maxVal) * 100));
          const nextPct =
            idx < stages.length - 1
              ? Math.max(18, Math.min(100, (stages[idx + 1].value / maxVal) * 100))
              : widthPct * 0.92;
          const isHovered = hoveredId === stage.id;

          // Tapered trapezoid clipPath for smooth horizontal tunnel feel
          const leftInsetNext = Math.max(0, (100 - (nextPct / widthPct) * 100) / 2);
          const clipBottomLeft = idx < stages.length - 1 ? `${Math.min(14, leftInsetNext)}%` : '2%';
          const clipBottomRight = idx < stages.length - 1 ? `${Math.max(86, 100 - leftInsetNext)}%` : '98%';

          return (
            <div
              key={stage.id}
              onMouseEnter={() => setHoveredId(stage.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`rounded-xl px-2.5 py-1 transition-colors ${isHovered ? 'bg-[var(--bg-panel-subtle)]/75' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className="font-medium text-[var(--text-primary)] truncate">
                  {idx + 1}. {stage.label}
                </span>
                <span className="tabular-nums shrink-0 flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCurrency(stage.value, currency, { compact: Math.abs(stage.value) >= 10_000_000 })}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] text-[10px] font-bold tabular-nums">
                    {stage.retentionPct.toFixed(1)}%
                  </span>
                </span>
              </div>

              <div className="w-full h-5 bg-[var(--bg-panel-subtle)] rounded overflow-hidden flex items-center">
                <div
                  className="h-full transition-all duration-300 mx-auto"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: stage.color,
                    clipPath: `polygon(0% 0%, 100% 0%, ${clipBottomRight} 100%, ${clipBottomLeft} 100%)`,
                    opacity: hoveredId && !isHovered ? 0.55 : 1,
                  }}
                />
              </div>

              {isHovered && stage.subtext && (
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">{stage.subtext}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Flat 2D Column Chart (Rounded Top Caps, Zero 3D)                        */
/* -------------------------------------------------------------------------- */

export function ColumnComparisonChart({
  title,
  subtitle,
  data,
  currency,
  primaryLabel,
  secondaryLabel,
  modeOptions,
  activeMode,
  onModeChange,
}: {
  title: string;
  subtitle: string;
  data: ColumnDatum[];
  currency: CurrencyCode | '';
  primaryLabel: string;
  secondaryLabel?: string;
  modeOptions?: Array<{ key: string; label: string }>;
  activeMode?: string;
  onModeChange?: (key: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.primary, d.secondary ?? 0])
  );
  const gridSteps = [0, 0.25, 0.5, 0.75, 1];
  const hasSecondary = Boolean(secondaryLabel && data.some((d) => (d.secondary ?? 0) > 0));

  return (
    <div className="noryva-card p-5 flex flex-col gap-3 min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">{title}</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
        </div>
        {modeOptions && modeOptions.length > 0 && onModeChange && (
          <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] shrink-0">
            {modeOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onModeChange(opt.key)}
                className={`px-3 py-1 text-[11px] font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === opt.key
                    ? 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Locked shared-height plot area so gridlines and bar bottoms stay exact */}
      <div className="w-full pt-2">
        <div className="relative h-44 w-full">
          {/* Horizontal Gridlines locked to exact 0–100% plot box */}
          <div className="absolute inset-0 pointer-events-none flex flex-col justify-between">
            {[...gridSteps].reverse().map((step) => (
              <div key={step} className="w-full flex items-center gap-2">
                <span className="text-[10px] tabular-nums text-[var(--text-secondary)] w-14 text-right shrink-0 leading-none">
                  {formatCurrency(maxVal * step, currency, { compact: true })}
                </span>
                <div className="flex-1 border-t border-[var(--border-hairline)]" />
              </div>
            ))}
          </div>

          {/* Columns inside exact same 0–100% height box */}
          <div className="absolute inset-y-0 left-16 right-1 z-10 flex items-end justify-around gap-1.5 sm:gap-2">
            {data.map((item, idx) => {
              const pHeight = Math.max(2, (item.primary / maxVal) * 100);
              const sHeight = hasSecondary ? Math.max(2, ((item.secondary ?? 0) / maxVal) * 100) : 0;
              const isHovered = hoveredIdx === idx;
              const barColor = item.highlight ? '#CCFF33' : 'var(--text-primary)';
              const alignClass =
                idx === 0
                  ? 'left-0 translate-x-0'
                  : idx === data.length - 1
                    ? 'right-0 translate-x-0'
                    : 'left-1/2 -translate-x-1/2';
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="relative flex-1 h-full flex items-end justify-center cursor-pointer min-w-0"
                >
                  {isHovered && (
                    <div
                      className={`absolute -top-2 ${alignClass} -translate-y-full z-20 px-3 py-2 rounded-2xl bg-[#111418] text-white text-[11px] whitespace-nowrap shadow-xl pointer-events-none`}
                    >
                      <p className="font-bold text-[#CCFF33]">{item.sublabel || item.label}</p>
                      <p className="tabular-nums">
                        {primaryLabel}: {formatCurrency(item.primary, currency)}
                      </p>
                      {hasSecondary && item.secondary !== undefined && (
                        <p className="tabular-nums text-[#CBD5E1]">
                          {secondaryLabel}: {formatCurrency(item.secondary, currency)}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="w-full max-w-[40px] h-full flex items-end justify-center gap-1">
                    <div
                      className="flex-1 rounded-t-[5px] transition-all duration-200"
                      style={{
                        height: `${pHeight}%`,
                        backgroundColor: barColor,
                        opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1,
                      }}
                    />
                    {hasSecondary && (
                      <div
                        className="flex-1 rounded-t-[6px] bg-[var(--accent-danger)] transition-all duration-200"
                        style={{
                          height: `${sHeight}%`,
                          opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* X Labels cleanly below the plot */}
        <div className="pl-16 pr-1 pt-2 flex items-center justify-around gap-1.5">
          {data.map((item) => (
            <span
              key={`lbl-${item.id}`}
              className={`flex-1 text-center text-[10.5px] truncate tabular-nums min-w-0 ${
                item.highlight ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Footer Legend */}
      <div className="flex flex-wrap items-center gap-4 mt-3 pt-3 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[var(--text-primary)]" />
          {primaryLabel}
        </span>
        {hasSecondary && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent-danger)]" />
            {secondaryLabel}
          </span>
        )}
        {data.some((d) => d.highlight) && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CCFF33]" />
            Active Primary
          </span>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Horizontal 2D Ranked Bar Chart (#2563EB default, #EAB308 active NG)     */
/* -------------------------------------------------------------------------- */

export function RankedBarChart({
  title,
  subtitle,
  data,
  currency,
  modeOptions,
  activeMode,
  onModeChange,
}: {
  title: string;
  subtitle: string;
  data: RankedBarDatum[];
  currency: CurrencyCode | '';
  modeOptions?: Array<{ key: string; label: string }>;
  activeMode?: string;
  onModeChange?: (key: string) => void;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="noryva-card p-5 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">{title}</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
        </div>
        {modeOptions && modeOptions.length > 0 && onModeChange && (
          <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] shrink-0">
            {modeOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onModeChange(opt.key)}
                className={`px-3 py-1 text-[11px] font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === opt.key
                    ? 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2.5 min-w-0">
        {data.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            Add entries or deductions to populate ranked bars.
          </p>
        ) : (
          data.map((item) => {
            const pct = Math.max(2, Math.min(100, (item.value / maxVal) * 100));
            return (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`truncate ${
                        item.highlight
                          ? 'font-bold text-[var(--text-primary)]'
                          : 'font-medium text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.highlight && (
                      <span className="px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-[#CCFF33] text-[#111418] shrink-0">
                        Primary
                      </span>
                    )}
                    {item.meta && (
                      <span className="text-[11px] text-[var(--text-secondary)] truncate hidden sm:inline">
                        {item.meta}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                    {item.displayValue ?? formatCurrency(item.value, currency)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[var(--bg-panel-subtle)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: item.highlight ? '#CCFF33' : 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. 2D Line Chart (Crosshair Tooltip + Timeframe Pills 1M/6M/YTD/1Y/ALL)    */
/* -------------------------------------------------------------------------- */

const TIMEFRAMES: LineTimeframe[] = ['7D', '30D', '12M', '1M', '6M', 'YTD', '1Y', 'ALL'];

export function CashflowLineChart({
  title,
  subtitle,
  seriesByTimeframe,
  currency,
  primaryLabel = 'Cumulative Net Cash',
  secondaryLabel = 'Cumulative Tax',
  strokeColor = '#111418',
  secondaryColor = '#C4211D',
  defaultTimeframe = '30D',
}: {
  title: string;
  subtitle: string;
  seriesByTimeframe: Partial<Record<LineTimeframe, LineDatum[]>>;
  currency: CurrencyCode | '';
  primaryLabel?: string;
  secondaryLabel?: string;
  strokeColor?: string;
  secondaryColor?: string;
  defaultTimeframe?: LineTimeframe;
}) {
  const availableTimeframes = useMemo(
    () => TIMEFRAMES.filter((tf) => Array.isArray(seriesByTimeframe[tf]) && (seriesByTimeframe[tf]?.length ?? 0) > 0),
    [seriesByTimeframe]
  );
  const initialTf = availableTimeframes.includes(defaultTimeframe)
    ? defaultTimeframe
    : availableTimeframes[0] || 'YTD';
  const [timeframe, setTimeframe] = useState<LineTimeframe>(initialTf);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const data = seriesByTimeframe[timeframe] || [];
  const hasSecondary = data.some((d) => typeof d.secondary === 'number');

  const W = 680;
  const H = 190;
  const padL = 74;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const { minVal, maxVal, primaryPath, areaPath, secondaryPath, points } = useMemo(() => {
    if (data.length === 0) {
      return { minVal: 0, maxVal: 1, primaryPath: '', areaPath: '', secondaryPath: '', points: [] as Array<{ x: number; y1: number; y2?: number }> };
    }
    const vals = data.flatMap((d) => (typeof d.secondary === 'number' ? [d.primary, d.secondary] : [d.primary]));
    const min = Math.min(0, ...vals);
    const max = Math.max(1, ...vals);
    const span = max - min || 1;
    const xAt = (i: number) => (data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW);
    const yAt = (v: number) => padT + innerH - ((v - min) / span) * innerH;

    const pts = data.map((d, i) => ({
      x: xAt(i),
      y1: yAt(d.primary),
      y2: typeof d.secondary === 'number' ? yAt(d.secondary) : undefined,
    }));
    const pPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y1.toFixed(1)}`).join(' ');
    const baseY = yAt(0);
    const aPath =
      pts.length > 0
        ? `${pPath} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`
        : '';
    const sPath = hasSecondary
      ? pts
          .filter((p) => typeof p.y2 === 'number')
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.y2 as number).toFixed(1)}`)
          .join(' ')
      : '';
    return { minVal: min, maxVal: max, primaryPath: pPath, areaPath: aPath, secondaryPath: sPath, points: pts };
  }, [data, hasSecondary, innerH, innerW]);

  const handleMove = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || data.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      const dist = Math.abs(p.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setHoverIdx(best);
  };

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const activeDatum = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="noryva-card p-5 flex flex-col min-w-0 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 min-w-0">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">{title}</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
        </div>

        <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] shrink-0 max-w-full overflow-x-auto">
          {availableTimeframes.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => {
                setTimeframe(tf);
                setHoverIdx(null);
              }}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                timeframe === tf
                  ? 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto max-h-56 cursor-crosshair block"
          onMouseMove={(e) => handleMove(e.clientX)}
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={`line-wash-${strokeColor.replace('#', '')}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.2" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + (1 - t) * innerH;
            const v = minVal + (maxVal - minVal) * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-secondary)"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {formatCurrency(v, currency, { compact: true })}
                </text>
              </g>
            );
          })}

          {/* Area wash + Primary 2px line */}
          {areaPath && (
            <path d={areaPath} fill={`url(#line-wash-${strokeColor.replace('#', '')})`} />
          )}
          {primaryPath && (
            <path
              d={primaryPath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {secondaryPath && (
            <path
              d={secondaryPath}
              fill="none"
              stroke={secondaryColor}
              strokeWidth="2"
              strokeDasharray="4 3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* X Axis Labels */}
          {data.map((d, i) => {
            const stride = data.length > 10 ? 3 : data.length > 7 ? 2 : 1;
            if (i % stride !== 0 && i !== data.length - 1) return null;
            return (
              <text
                key={`${d.label}-${i}`}
                x={points[i]?.x ?? 0}
                y={H - 7}
                textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
                fill="var(--text-secondary)"
                fontSize="10"
                className="tabular-nums"
              >
                {d.label}
              </text>
            );
          })}

          {/* Crosshair Hover Indicator */}
          {activePoint && (
            <g pointerEvents="none">
              <line
                x1={activePoint.x}
                y1={padT}
                x2={activePoint.x}
                y2={H - padB}
                stroke="var(--text-secondary)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y1}
                r="4.5"
                fill={strokeColor}
                stroke="var(--bg-panel)"
                strokeWidth="2"
              />
              {typeof activePoint.y2 === 'number' && (
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y2}
                  r="4"
                  fill={secondaryColor}
                  stroke="var(--bg-panel)"
                  strokeWidth="2"
                />
              )}
            </g>
          )}
        </svg>

        {/* Crosshair Floating Tooltip */}
        {activePoint && activeDatum && (
          <div
            className="absolute top-2 z-20 px-3 py-2 rounded-2xl bg-[#111418] text-white text-[11px] shadow-xl pointer-events-none"
            style={{
              left: `${Math.min(72, Math.max(8, (activePoint.x / W) * 100))}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <p className="font-bold text-[#CCFF33] mb-0.5">{activeDatum.label}</p>
            <p className="tabular-nums flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: strokeColor }} />
              {primaryLabel}: <span className="font-semibold">{formatCurrency(activeDatum.primary, currency)}</span>
            </p>
            {hasSecondary && typeof activeDatum.secondary === 'number' && (
              <p className="tabular-nums flex items-center gap-1.5 mt-0.5 text-[#CBD5E1]">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: secondaryColor }} />
                {secondaryLabel}: <span className="font-semibold text-white">{formatCurrency(activeDatum.secondary, currency)}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 mt-2 pt-3 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-[2px] rounded" style={{ backgroundColor: strokeColor }} />
          {primaryLabel}
        </span>
        {hasSecondary && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-[2px] rounded border-t-2 border-dashed" style={{ borderColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        )}
      </div>
    </div>
  );
}
