import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { budgetStatus, carFundBalance, inMonth, monthSummary } from '../lib/calc';
import { fmtDate, monthLabel, rs, todayIso } from '../lib/format';
import { generateInsights } from '../lib/insights';
import { clearSampleData } from '../data/repo';
import { Empty, MonthPicker, Page, ProgressBar, Stat, levelText } from '../components/ui';

export default function MonthView() {
  const app = useApp();
  const { categories, expenses, settings, month, payer, catName, navigate, hasSample, toast } = app;
  const [showAll, setShowAll] = useState(false);

  const status = useMemo(() => budgetStatus(categories, expenses, month), [categories, expenses, month]);
  const summary = useMemo(() => monthSummary(categories, expenses, month, settings), [categories, expenses, month, settings]);
  const carBal = useMemo(() => carFundBalance(settings, expenses, month), [settings, expenses, month]);
  const entries = useMemo(
    () => expenses.filter(inMonth(month)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [expenses, month],
  );
  const topInsight = useMemo(
    () => generateInsights(categories, expenses, settings, month, todayIso()).find((i) => i.tone === 'bad' || i.tone === 'warn'),
    [categories, expenses, settings, month],
  );

  const shown = showAll ? entries : entries.slice(0, 15);
  const sections = [
    { title: 'Shared', rows: status.filter((s) => s.category.kind === 'shared') },
    { title: 'Personal', rows: status.filter((s) => s.category.kind === 'personal') },
  ];
  const overall = summary.budgetTotal ? summary.spentTotal / summary.budgetTotal : 0;

  return (
    <Page title="This month">
      <MonthPicker />

      {hasSample && (
        <div className="card flex items-center justify-between gap-3 bg-amber-50! ring-amber-200! dark:bg-amber-950/40! dark:ring-amber-900!">
          <span className="text-sm">Sample data is loaded for the last 3 months — use ‹ to look back.</span>
          <button
            className="btn-ghost min-h-10! shrink-0 text-sm"
            onClick={async () => {
              if (!confirm('Remove all sample entries? Your own entries stay.')) return;
              const n = await clearSampleData();
              toast(`Removed ${n} sample entries`);
            }}
          >
            Clear sample
          </button>
        </div>
      )}

      <div className="card">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium muted">Spent of budget</span>
          <span className={`text-sm font-semibold ${levelText[overall > 1 ? 'over' : overall >= 0.8 ? 'warn' : 'ok']}`}>{Math.round(overall * 100)}%</span>
        </div>
        <div className="tnum mt-1 text-3xl font-bold">
          {rs(summary.spentTotal)} <span className="text-base font-medium muted">/ {rs(summary.budgetTotal)}</span>
        </div>
        <div className="mt-2">
          <ProgressBar pct={overall} level={overall > 1 ? 'over' : overall >= 0.8 ? 'warn' : 'ok'} />
        </div>
        {summary.weddingFundSpent > 0 && <div className="mt-2 text-xs muted">+ {rs(summary.weddingFundSpent)} paid from the wedding fund (not counted)</div>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label={`${payer('p1')}'s share`} value={rs(summary.myShare.p1)} sub={`${settings.splitP1}% shared + personal`} />
        <Stat label={`${payer('p2')}'s share`} value={rs(summary.myShare.p2)} sub={`${100 - settings.splitP1}% shared + personal`} />
        <Stat
          label={`${payer('p1')} saves`}
          value={rs(summary.plannedSavings.p1)}
          tone={summary.plannedSavings.p1 >= 0 ? 'good' : 'bad'}
          sub={`of ${rs(summary.incomeLkr.p1)} income`}
        />
        <Stat
          label={`${payer('p2')} saves`}
          value={rs(summary.plannedSavings.p2)}
          tone={summary.plannedSavings.p2 >= 0 ? 'good' : 'bad'}
          sub={`of ${rs(summary.incomeLkr.p2)} income`}
        />
      </div>
      <p className="-mt-2 text-xs muted">
        Savings = income − your share of spending. For {payer('p1')}, car repairs are replaced by the fixed {rs(settings.carFund.monthly)} car-fund set-aside.
      </p>

      {topInsight && (
        <button className="card w-full text-left text-sm" onClick={() => navigate('insights')}>
          <span className="font-semibold text-amber-600 dark:text-amber-400">Heads up · </span>
          {topInsight.text} <span className="text-teal-700 dark:text-teal-400">More insights →</span>
        </button>
      )}

      {sections.map((sec) => (
        <section key={sec.title} className="card space-y-4">
          <h2 className="font-semibold">{sec.title}</h2>
          {sec.rows.map((s) => {
            const isCar = s.category.id === settings.carFund.categoryId;
            return (
              <div key={s.category.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{s.category.name}</span>
                  <span className="tnum shrink-0 text-sm">
                    <span className="font-semibold">{rs(s.spent)}</span>
                    <span className="muted"> / {rs(s.budget)}</span>
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar pct={s.pct} level={isCar && carBal >= 0 ? (s.level === 'over' ? 'warn' : s.level) : s.level} />
                </div>
                <div className={`mt-1 text-xs ${levelText[isCar && carBal >= 0 && s.level === 'over' ? 'warn' : s.level]}`}>
                  {s.level === 'over' ? `${rs(s.spent - s.budget)} over${isCar && carBal >= 0 ? ', covered by the car fund' : ''}` : `${rs(s.remaining)} left`}
                  {isCar && (
                    <button className="ml-2 font-medium text-teal-700 dark:text-teal-400" onClick={() => navigate('car')}>
                      · car fund {rs(carBal)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      ))}

      <section>
        <h2 className="mb-2 font-semibold">Entries · {monthLabel(month)}</h2>
        {entries.length === 0 ? (
          <Empty>Nothing logged yet. Tap + to add.</Empty>
        ) : (
          <ul className="card divide-y divide-slate-100 p-0! dark:divide-slate-800">
            {shown.map((e) => (
              <li key={e.id}>
                <button className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-slate-50 dark:active:bg-slate-800" onClick={() => navigate(`edit/${e.id}`)}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {e.item}
                      {e.oneOff && <span className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">ONE-OFF</span>}
                      {e.fromWeddingFund && <span className="ml-1.5 rounded bg-pink-100 px-1.5 py-0.5 text-[10px] font-semibold text-pink-700 dark:bg-pink-950 dark:text-pink-300">WEDDING FUND</span>}
                    </div>
                    <div className="truncate text-xs muted">
                      {fmtDate(e.date)} · {catName(e.categoryId)} · {payer(e.paidBy)}
                    </div>
                  </div>
                  <div className="tnum shrink-0 font-semibold">{rs(e.amount)}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
        {entries.length > 15 && !showAll && (
          <button className="btn-ghost mt-2 w-full" onClick={() => setShowAll(true)}>
            Show all {entries.length}
          </button>
        )}
      </section>
    </Page>
  );
}
