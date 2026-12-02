import { useMemo, useState } from 'react';
import { useApp } from '../context';
import type { PayerId } from '../data/types';
import { budgetStatus, fundBalance, inMonth, isFund, monthSummary, settleUp } from '../lib/calc';
import { fmtDate, monthLabel, rs, todayIso } from '../lib/format';
import { generateInsights } from '../lib/insights';
import { Empty, MonthPicker, Page, ProgressBar, Stat, levelText } from '../components/ui';
import { NORMAL_COLOR, ONEOFF_COLOR } from '../components/BarChart';
import { SyncBadge } from '../components/Sync';

type PayerFilter = 'all' | PayerId;
// Remembered while the app is open, so it survives opening an entry and coming back.
let lastFilter: PayerFilter = 'all';

export default function MonthView() {
  const app = useApp();
  const { categories, expenses, settlements, settings, month, payer, catName, navigate } = app;
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilterState] = useState<PayerFilter>(lastFilter);
  const setFilter = (f: PayerFilter) => {
    lastFilter = f;
    setFilterState(f);
    setShowAll(false);
  };
  /** From the "Who paid" card: show that person's entries and jump to the list. */
  const showPayer = (p: PayerId) => {
    setFilter(p);
    requestAnimationFrame(() => document.getElementById('entries')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const status = useMemo(() => budgetStatus(categories, expenses, month), [categories, expenses, month]);
  const summary = useMemo(() => monthSummary(categories, expenses, month, settings), [categories, expenses, month, settings]);
  const paid = useMemo(
    () => settleUp(categories, expenses, settlements, month, settings.splitP1),
    [categories, expenses, settlements, month, settings.splitP1],
  );
  const fundBal = useMemo(
    () => new Map(categories.filter(isFund).map((c) => [c.id, fundBalance(c, expenses, month)])),
    [categories, expenses, month],
  );
  const entries = useMemo(
    () => expenses.filter(inMonth(month)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [expenses, month],
  );
  const topInsight = useMemo(
    () => generateInsights(categories, expenses, settings, month, todayIso()).find((i) => i.tone === 'bad' || i.tone === 'warn'),
    [categories, expenses, settings, month],
  );

  const filtered = filter === 'all' ? entries : entries.filter((e) => e.paidBy === filter);
  const shown = showAll ? filtered : filtered.slice(0, 15);
  const count = (f: PayerFilter) => (f === 'all' ? entries.length : entries.filter((e) => e.paidBy === f).length);
  const sections = [{ title: `Categories · split ${settings.splitP1}/${100 - settings.splitP1}`, rows: status }];
  const overall = summary.budgetTotal ? summary.spentTotal / summary.budgetTotal : 0;

  return (
    <Page title="This month" right={<SyncBadge />}>
      <MonthPicker />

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

      <WhoPaid paid={paid} onPayer={showPayer} />

      <div className="grid grid-cols-2 gap-3">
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
        Savings = income − your share of spending, counting each fund category (car, house…) as its steady monthly set-aside instead of the actual bills.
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
            const bal = fundBal.get(s.category.id);
            const covered = bal !== undefined && bal >= 0 && s.level === 'over';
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
                  <ProgressBar pct={s.pct} level={covered ? 'warn' : s.level} />
                </div>
                <div className={`mt-1 text-xs ${levelText[covered ? 'warn' : s.level]}`}>
                  {s.level === 'none' ? 'No budget set' : s.level === 'over' ? `${rs(s.spent - s.budget)} over${covered ? ', covered by its fund' : ''}` : `${rs(s.remaining)} left`}
                  {bal !== undefined && (
                    <button className={`ml-2 font-medium ${bal < 0 ? 'text-red-600 dark:text-red-400' : 'text-teal-700 dark:text-teal-400'}`} onClick={() => navigate(`funds/${s.category.id}`)}>
                      · fund {rs(bal)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      ))}

      <section id="entries" className="scroll-mt-4">
        <h2 className="mb-2 font-semibold">Entries · {monthLabel(month)}</h2>
        {entries.length > 0 && (
          <div className="mb-2 flex gap-2" role="radiogroup" aria-label="Paid by">
            {(['all', 'p1', 'p2'] as const).map((f) => (
              <button key={f} role="radio" aria-checked={filter === f} className={filter === f ? 'chip-on' : 'chip-off'} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : payer(f)}
                <span className={`ml-1.5 tnum text-xs ${filter === f ? 'opacity-80' : 'muted'}`}>{count(f)}</span>
              </button>
            ))}
          </div>
        )}
        {entries.length > 0 && filter !== 'all' && (
          <p className="mb-2 text-sm muted">
            Paid by {payer(filter)}: <strong className="tnum text-slate-900 dark:text-slate-100">{rs(filtered.reduce((a, e) => a + e.amount, 0))}</strong>
          </p>
        )}
        {entries.length === 0 ? (
          <Empty>Nothing logged yet. Tap + to add.</Empty>
        ) : filtered.length === 0 ? (
          <Empty>Nothing paid by {payer(filter as PayerId)} this month.</Empty>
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
        {filtered.length > 15 && !showAll && (
          <button className="btn-ghost mt-2 w-full" onClick={() => setShowAll(true)}>
            Show all {filtered.length}
          </button>
        )}
      </section>
    </Page>
  );
}

/** Actually paid by each person this month, against their fair share, and who owes whom. */
function WhoPaid({ paid, onPayer }: { paid: ReturnType<typeof settleUp>; onPayer: (p: PayerId) => void }) {
  const { payer, settings, navigate } = useApp();
  const total = paid.paid.p1 + paid.paid.p2;
  const p1Frac = total ? paid.paid.p1 / total : 0;
  const owed = Math.abs(paid.p2OwesP1);
  const debtor = paid.p2OwesP1 > 0 ? 'p2' : 'p1';
  const creditor = debtor === 'p1' ? 'p2' : 'p1';
  const people = [
    { p: 'p1' as const, color: NORMAL_COLOR, pct: settings.splitP1 },
    { p: 'p2' as const, color: ONEOFF_COLOR, pct: 100 - settings.splitP1 },
  ];
  return (
    <div className="card">
      <h2 className="mb-2 font-semibold">Who paid</h2>
      <div className="grid grid-cols-2 gap-3">
        {people.map(({ p, color, pct }) => (
          <button key={p} className="-m-1 rounded-xl p-1 text-left active:bg-slate-100 dark:active:bg-slate-800" onClick={() => onPayer(p)}>
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
              {payer(p)} paid
            </div>
            <div className="tnum mt-0.5 text-xl font-bold">{rs(paid.paid[p])}</div>
            <div className="tnum text-xs muted">
              share ({pct}%) {rs(paid.share[p])}
            </div>
            <div className="mt-0.5 text-xs font-medium text-teal-700 dark:text-teal-400">See entries →</div>
          </button>
        ))}
      </div>
      {total > 0 && (
        <div className="relative mt-3" aria-hidden>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div style={{ width: `${p1Frac * 100}%`, background: NORMAL_COLOR }} />
            <div className="flex-1" style={{ background: p1Frac < 1 ? ONEOFF_COLOR : undefined }} />
          </div>
          {/* fair-share marker */}
          <div className="absolute -top-1 h-5 w-0.5 rounded bg-slate-900 dark:bg-white" style={{ left: `calc(${settings.splitP1}% - 1px)` }} />
          <div className="mt-1 text-[11px] muted" style={{ paddingLeft: `calc(${Math.min(settings.splitP1, 75)}% - 2.5rem)` }}>
            ▲ {settings.splitP1}/{100 - settings.splitP1} line
          </div>
        </div>
      )}
      <button
        className="mt-2 flex min-h-11 w-full items-center justify-between rounded-xl bg-slate-50 px-3 text-left text-sm active:bg-slate-100 dark:bg-slate-950 dark:active:bg-slate-800"
        onClick={() => navigate('settle')}
      >
        <span>
          {total === 0 ? (
            'Nothing paid yet'
          ) : owed === 0 ? (
            'All square ✅'
          ) : (
            <>
              <strong>
                {payer(debtor)} owes {payer(creditor)} {rs(owed)}
              </strong>
              {paid.settledToP1 !== 0 && <span className="muted"> (after settlements)</span>}
            </>
          )}
        </span>
        <span className="font-semibold text-teal-700 dark:text-teal-400">Settle →</span>
      </button>
    </div>
  );
}
