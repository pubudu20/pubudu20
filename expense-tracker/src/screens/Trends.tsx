import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { isBudgeted, monthRange, monthlyByCategory, risingCategories, sum } from '../lib/calc';
import { fmtDate, monthLabel, monthOf, rs } from '../lib/format';
import { BarChart, Legend } from '../components/BarChart';
import { Empty, MonthPicker, Page } from '../components/ui';

const RANGE = 6;

export default function Trends() {
  const { categories, expenses, month, catName, navigate } = useApp();
  const [table, setTable] = useState(false);
  const months = useMemo(() => monthRange(month, RANGE), [month]);

  const byCat = useMemo(() => monthlyByCategory(expenses, months), [expenses, months]);
  const flags = useMemo(() => risingCategories(expenses, month), [expenses, month]);
  const oneOffs = useMemo(
    () => expenses.filter((e) => e.oneOff && isBudgeted(e) && months.includes(monthOf(e.date))).sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, months],
  );

  const normalTotals = months.map((_, i) => sum([...byCat.values()].map((v) => v[i])));
  const oneOffTotals = months.map((m) => sum(oneOffs.filter((e) => monthOf(e.date) === m).map((e) => e.amount)));
  const hasData = normalTotals.some((v) => v > 0) || oneOffTotals.some((v) => v > 0);

  return (
    <Page title="Trends">
      <MonthPicker />
      {!hasData ? (
        <Empty>No spending in the 6 months to {monthLabel(month)}.</Empty>
      ) : (
        <>
          <div className="card">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">All categories · 6 months</h2>
              <button className="min-h-10 px-2 text-sm font-medium text-teal-700 dark:text-teal-400" onClick={() => setTable(!table)}>
                {table ? 'Chart' : 'Table'}
              </button>
            </div>
            {table ? (
              <table className="w-full text-sm tnum">
                <thead>
                  <tr className="text-xs uppercase muted">
                    <th className="text-left font-medium">Month</th>
                    <th className="text-right font-medium">Normal</th>
                    <th className="text-right font-medium">One-off</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {months.map((m, i) => (
                    <tr key={m}>
                      <td className="py-2">{monthLabel(m, true)}</td>
                      <td className="py-2 text-right">{rs(normalTotals[i])}</td>
                      <td className="py-2 text-right">{oneOffTotals[i] ? rs(oneOffTotals[i]) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <>
                <BarChart months={months} normal={normalTotals} oneOff={oneOffTotals} />
                <div className="mt-2">
                  <Legend />
                </div>
              </>
            )}
          </div>

          <div className="card">
            <h2 className="font-semibold">Rising vs 3-month average</h2>
            <p className="mb-2 text-sm muted">Categories more than 20% above the average of the 3 months before {monthLabel(month)} (one-offs excluded).</p>
            {flags.length === 0 ? (
              <p className="text-sm">Nothing unusual. ✅</p>
            ) : (
              <ul className="space-y-2">
                {flags.map((f) => (
                  <li key={f.categoryId} className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 dark:bg-amber-950/40">
                    <span>
                      <span aria-hidden>▲ </span>
                      <span className="font-medium">{catName(f.categoryId)}</span>
                      <span className="block text-xs muted">
                        {rs(f.current)} vs avg {rs(f.avg3)}
                      </span>
                    </span>
                    <span className="tnum font-bold text-amber-700 dark:text-amber-400">+{Math.round(f.change * 100)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card">
            <h2 className="font-semibold">One-off spikes</h2>
            <p className="mb-2 text-sm muted">Kept separate so they don't distort normal-month trends. Mark any expense as one-off when editing it.</p>
            {oneOffs.length === 0 ? (
              <p className="text-sm muted">None in this period.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {oneOffs.map((e) => (
                  <li key={e.id}>
                    <button className="flex min-h-12 w-full items-center justify-between gap-2 text-left" onClick={() => navigate(`edit/${e.id}`)}>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.item}</span>
                        <span className="text-xs muted">
                          {fmtDate(e.date)} · {catName(e.categoryId)}
                        </span>
                      </span>
                      <span className="tnum shrink-0 font-semibold">{rs(e.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <h2 className="pt-2 font-semibold">By category</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categories.map((c) => {
              const vals = byCat.get(c.id) ?? months.map(() => 0);
              if (!vals.some((v) => v > 0)) return null;
              const flagged = flags.find((f) => f.categoryId === c.id);
              return (
                <div key={c.id} className="card">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="truncate font-medium">{c.name}</h3>
                    {flagged && <span className="shrink-0 text-xs font-bold text-amber-700 dark:text-amber-400">▲ {Math.round(flagged.change * 100)}%</span>}
                  </div>
                  <BarChart months={months} normal={vals} reference={{ value: c.budget, label: 'budget' }} height={110} compact />
                  <div className="text-xs muted">Dashed line = monthly budget {rs(c.budget)}</div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
