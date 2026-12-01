import { useMemo } from 'react';
import { useApp } from '../context';
import { carFundLedger } from '../lib/calc';
import { currentMonth, fmtDate, monthLabel, rs } from '../lib/format';
import { Page } from '../components/ui';

export default function CarFund() {
  const { settings, expenses, catName, navigate } = useApp();
  const now = currentMonth();
  const rows = useMemo(() => carFundLedger(settings, expenses, now), [settings, expenses, now]);
  const balance = rows.length ? rows[rows.length - 1].balance : settings.carFund.opening;
  const repairs = expenses
    .filter((e) => e.categoryId === settings.carFund.categoryId && !e.fromWeddingFund && e.date.slice(0, 7) >= settings.carFund.startMonth)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Page title="Car fund">
      <div className="card text-center">
        <p className="text-sm muted">Balance · 1999 Nissan Wingroad</p>
        <p className={`tnum mt-1 text-4xl font-extrabold ${balance < 0 ? 'text-red-600 dark:text-red-400' : 'text-teal-700 dark:text-teal-400'}`}>{rs(balance)}</p>
        <p className="mt-2 text-sm muted">
          {rs(settings.carFund.monthly)} accrues every month since {monthLabel(settings.carFund.startMonth)}
          {settings.carFund.opening ? ` (opening ${rs(settings.carFund.opening)})` : ''}. Every "{catName(settings.carFund.categoryId)}" expense draws it down.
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
              <th className="text-right font-medium">Repairs</th>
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

      {repairs.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-semibold">Repairs & maintenance</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {repairs.map((e) => (
              <li key={e.id}>
                <button className="flex min-h-12 w-full items-center justify-between gap-2 text-left" onClick={() => navigate(`edit/${e.id}`)}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{e.item}</span>
                    <span className="text-xs muted">{fmtDate(e.date)}{e.oneOff ? ' · one-off' : ''}</span>
                  </span>
                  <span className="tnum shrink-0 font-semibold">{rs(e.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
