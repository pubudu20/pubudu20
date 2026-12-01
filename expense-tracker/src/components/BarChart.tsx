import { useState } from 'react';
import { monthLabel, rs, rsShort } from '../lib/format';

/** Validated pair (light + dark surfaces): normal spending vs one-off spikes. */
export const NORMAL_COLOR = '#0d9488';
export const ONEOFF_COLOR = '#8b5cf6';

/** Rect with only the top corners rounded (data end), anchored to the baseline. */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

interface Props {
  months: string[];
  normal: number[];
  oneOff?: number[];
  /** Dashed reference line (e.g. budget or 3-month average). */
  reference?: { value: number; label: string };
  height?: number;
  compact?: boolean;
}

/**
 * Month-over-month bars. Tap/hover a column to read its exact value in the
 * header line (a tooltip that works the same with a finger as with a mouse).
 */
export function BarChart({ months, normal, oneOff, reference, height = 180, compact = false }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 320;
  const H = height;
  const pad = { l: compact ? 4 : 36, r: 4, t: 8, b: compact ? 16 : 22 };
  const totals = normal.map((v, i) => v + (oneOff?.[i] ?? 0));
  const max = Math.max(1, ...totals, reference?.value ?? 0) * 1.08;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const step = iw / months.length;
  const bw = Math.min(compact ? 22 : 34, step * 0.62);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = compact ? [] : [0, max / 2 / 1.08, max / 1.08].map((v) => Math.round(v));
  const active = sel ?? months.length - 1;

  return (
    <div>
      <div className="mb-1 min-h-5 text-sm tnum">
        <span className="font-semibold">{monthLabel(months[active], true)}:</span> {rs(normal[active])}
        {!!oneOff?.[active] && <span className="muted"> + {rs(oneOff[active])} one-off</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label="Monthly spending bar chart" onPointerLeave={() => setSel(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[10px] dark:fill-slate-400">
              {rsShort(t)}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const cx = pad.l + step * i + step / 2;
          const n = normal[i];
          const o = oneOff?.[i] ?? 0;
          const nTop = y(n);
          const oTop = y(n + o);
          const dim = sel !== null && sel !== i;
          return (
            <g key={m} opacity={dim ? 0.45 : 1}>
              {n > 0 && <path d={topRounded(cx - bw / 2, nTop, bw, y(0) - nTop, o > 0 ? 0 : 4)} fill={NORMAL_COLOR} />}
              {o > 0 && <path d={topRounded(cx - bw / 2, oTop, bw, Math.max(0, nTop - oTop - (n > 0 ? 2 : 0)), 4)} fill={ONEOFF_COLOR} />}
              <text x={cx} y={H - 4} textAnchor="middle" className={`text-[10px] ${i === active ? 'fill-slate-900 font-semibold dark:fill-slate-100' : 'fill-slate-500 dark:fill-slate-400'}`}>
                {monthLabel(m, true).split(' ')[0]}
              </text>
              {/* generous hit target: the whole column */}
              <rect x={pad.l + step * i} y={0} width={step} height={H} fill="transparent" onPointerEnter={() => setSel(i)} onPointerDown={() => setSel(i)} />
            </g>
          );
        })}
        {reference && reference.value > 0 && (
          <g pointerEvents="none">
            <line x1={pad.l} x2={W - pad.r} y1={y(reference.value)} y2={y(reference.value)} className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} strokeDasharray="4 4" />
            {!compact && (
              <text x={W - pad.r} y={y(reference.value) - 4} textAnchor="end" className="fill-slate-500 text-[10px] dark:fill-slate-400">
                {reference.label}
              </text>
            )}
          </g>
        )}
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
      </svg>
    </div>
  );
}

export function Legend() {
  return (
    <div className="flex gap-4 text-xs muted">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: NORMAL_COLOR }} /> Normal spending
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: ONEOFF_COLOR }} /> One-off
      </span>
    </div>
  );
}
