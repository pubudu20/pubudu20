import { useMemo } from 'react';
import { useApp } from '../context';
import { generateInsights, type InsightTone } from '../lib/insights';
import { todayIso } from '../lib/format';
import { MonthPicker, Page } from '../components/ui';

const style: Record<InsightTone, { icon: string; label: string; cls: string }> = {
  good: { icon: '✓', label: 'Good', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300' },
  warn: { icon: '!', label: 'Watch', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  bad: { icon: '✕', label: 'Over', cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
  info: { icon: 'i', label: 'Note', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
};

export default function Insights() {
  const { categories, expenses, settings, month } = useApp();
  const list = useMemo(() => generateInsights(categories, expenses, settings, month, todayIso()), [categories, expenses, settings, month]);
  return (
    <Page title="Insights">
      <MonthPicker />
      <ul className="space-y-3">
        {list.map((i, n) => (
          <li key={n} className="card flex gap-3">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${style[i.tone].cls}`} aria-label={style[i.tone].label}>
              {style[i.tone].icon}
            </span>
            <p className="pt-1">{i.text}</p>
          </li>
        ))}
      </ul>
    </Page>
  );
}
