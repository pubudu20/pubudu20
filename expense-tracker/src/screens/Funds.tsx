import { useMemo } from 'react';
import { useApp } from '../context';
import { fundLedger, isFund } from '../lib/calc';
import { currentMonth, fmtDate, monthLabel, rs } from '../lib/format';
import { Empty, Page } from '../components/ui';
import { IconNext } from '../components/Icons';
import type { Category } from '../data/types';

const balClass = (b: number) => (b < 0 ? 'text-red-600 dark:text-red-400' : 'text-teal-700 dark:text-teal-400');

/** Sinking funds: each fund category's budget accrues monthly and its spending draws it down. */
export default function Funds({ id }: { id?: string }) {
  const { categories } = useApp();
  const funds = categories.filter(isFund);
  const one = id ? funds.find((c) => c.id === id) : undefined;
  if (one) return <FundDetail category={one} />;
  return <FundList funds={funds} />;
}

function FundList({ funds }: { funds: Category[] }) {
  const { expenses, navigate } = useApp();
  const now = currentMonth();
  const rows = funds.map((c) => {
    const l = fundLedger(c, expenses, now);
    return { c, balance: l.length ? l[l.length - 1].balance : c.fund!.opening };
  });
  const total = rows.reduce((a, r) => a + r.balance, 0);
  return (
    <Page title="Funds">
      {funds.length === 0 ? (
        <Empty>No funds yet. Turn one on for a category in Settings → Categories & budgets.</Empty>
      ) : (
        <>
          <div className="card text-center">
            <p className="text-sm muted">All funds</p>
            <p className={`tnum mt-1 text-3xl font-extrabold ${balClass(total)}`}>{rs(total)}</p>
            <p className="mt-2 text-sm muted">Each fund's monthly budget is set aside every month; spending in that category is taken from it.</p>
          </div>
          <ul className="card divide-y divide-slate-100 p-0! dark:divide-slate-800">
            {rows.map(({ c, balance }) => (
              <li key={c.id}>
                <button className="flex min-h-16 w-full items-center gap-3 px-4 text-left active:bg-slate-50 dark:active:bg-slate-800" onClick={() => navigate(`funds/${c.id}`)}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="text-xs muted">{c.budget ? `${rs(c.budget)}/month` : 'No monthly amount set'}</span>
                  </span>
                  <span className={`tnum shrink-0 font-bold ${balClass(balance)}`}>{rs(balance)}</span>
                  <IconNext className="shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-center text-xs muted">Add or remove funds, and set the start month and opening balance, in Settings → Categories & budgets.</p>
    </Page>
  );
}

function FundDetail({ category: c }: { category: Category }) {
  const { expenses, navigate } = useApp();
  const now = currentMonth();
  const rows = useMemo(() => fundLedger(c, expenses, now), [c, expenses, now]);
  const balance = rows.length ? rows[rows.length - 1].balance : c.fund!.opening;
  const spends = expenses
    .filter((e) => e.categoryId === c.id && !e.fromWeddingFund && e.date.slice(0, 7) >= c.fund!.startMonth)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Page title={`${c.name} fund`}>
      <div className="card text-center">
        <p className="text-sm muted">Balance{c.id === 'car' ? ' · 1999 Nissan Wingroad' : ''}</p>
        <p className={`tnum mt-1 text-4xl font-extrabold ${balClass(balance)}`}>{rs(balance)}</p>
        <p className="mt-2 text-sm muted">
          {c.budget ? `${rs(c.budget)} is set aside every month` : 'Nothing is set aside yet (budget is Rs 0)'} since {monthLabel(c.fund!.startMonth)}
          {c.fund!.opening ? ` (opening ${rs(c.fund!.opening)})` : ''}. Every "{c.name}" expense is taken from it.
        </p>
        <button className="mt-2 min-h-11 text-sm font-semibold text-teal-700 dark:text-teal-400" onClick={() => navigate('settings')}>
          Change amount / start month →
        </button>
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">Month by month</h2>
        <table className="w-full text-sm tnum">
          <thead>
            <tr className="text-xs uppercase muted">
              <th className="text-left font-medium">Month</th>
              <th className="text-right font-medium">In</th>
              <th className="text-right font-medium">Spent</th>
              <th className="text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {[...rows].reverse().map((r) => (
              <tr key={r.month}>
                <td className="py-2">{monthLabel(r.month, true)}</td>
                <td className="py-2 text-right">+{rs(r.contribution)}</td>
                <td className="py-2 text-right">{r.spent ? `−${rs(r.spent)}` : '—'}</td>
                <td className={`py-2 text-right font-semibold ${r.balance < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>{rs(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {spends.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-semibold">Spending</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {spends.map((e) => (
              <li key={e.id}>
                <button className="flex min-h-12 w-full items-center justify-between gap-2 text-left" onClick={() => navigate(`edit/${e.id}`)}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{e.item}</span>
                    <span className="text-xs muted">
                      {fmtDate(e.date)}
                      {e.oneOff ? ' · one-off' : ''}
                    </span>
                  </span>
                  <span className="tnum shrink-0 font-semibold">{rs(e.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button className="btn-ghost w-full" onClick={() => navigate('funds')}>
        All funds
      </button>
    </Page>
  );
}
