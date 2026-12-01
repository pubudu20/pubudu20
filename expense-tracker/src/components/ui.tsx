import type { ReactNode } from 'react';
import type { BudgetLevel } from '../lib/calc';
import { addMonths, currentMonth, monthLabel } from '../lib/format';
import { useApp } from '../context';
import { IconBack, IconNext } from './Icons';

export function Page({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-6 pt-safe">
      <header className="flex min-h-14 items-center justify-between gap-2 pt-3">
        <h1 className="h-title">{title}</h1>
        {right}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function MonthPicker() {
  const { month, setMonth } = useApp();
  const isCurrent = month === currentMonth();
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <button className="grid h-12 w-12 place-items-center rounded-xl active:bg-slate-100 dark:active:bg-slate-800" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
        <IconBack />
      </button>
      <button className="flex-1 text-center font-semibold" onClick={() => setMonth(currentMonth())}>
        {monthLabel(month)}
        {!isCurrent && <span className="block text-xs font-normal text-teal-700 dark:text-teal-400">tap for this month</span>}
      </button>
      <button className="grid h-12 w-12 place-items-center rounded-xl active:bg-slate-100 dark:active:bg-slate-800" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
        <IconNext />
      </button>
    </div>
  );
}

const barColor: Record<BudgetLevel, string> = {
  ok: 'bg-teal-600 dark:bg-teal-500',
  warn: 'bg-amber-500',
  over: 'bg-red-600 dark:bg-red-500',
  none: 'bg-slate-300',
};

export function ProgressBar({ pct, level }: { pct: number; level: BudgetLevel }) {
  const w = Math.min(100, Math.max(0, pct * 100));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={Math.round(pct * 100)}>
      <div className={`h-full rounded-full transition-all ${barColor[level]}`} style={{ width: `${w}%` }} />
    </div>
  );
}

export const levelText: Record<BudgetLevel, string> = {
  ok: 'text-slate-500 dark:text-slate-400',
  warn: 'text-amber-600 dark:text-amber-400',
  over: 'text-red-600 dark:text-red-400',
  none: 'text-slate-400',
};

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-teal-700 dark:text-teal-400' : tone === 'bad' ? 'text-red-600 dark:text-red-400' : '';
  return (
    <div className="card p-3!">
      <div className="text-xs font-medium uppercase tracking-wide muted">{label}</div>
      <div className={`tnum mt-0.5 text-lg font-bold ${color}`}>{value}</div>
      {sub && <div className="text-xs muted">{sub}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${checked ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-7' : 'left-1'}`} />
      </button>
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card text-center muted">{children}</div>;
}

/** Date picker that always *displays* DD/MM/YYYY, whatever the phone's locale; opens the native picker on tap. */
export function DateField({ value, onChange, label = 'Date' }: { value: string; onChange: (iso: string) => void; label?: string }) {
  const [y, m, d] = value.split('-');
  return (
    <label className="input relative flex cursor-pointer items-center tnum">
      {`${d}/${m}/${y}`}
      <input type="date" className="absolute inset-0 opacity-0" value={value} aria-label={label} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </label>
  );
}
