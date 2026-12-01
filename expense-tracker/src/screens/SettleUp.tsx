import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { inMonth, isBudgeted, settleUp, sum } from '../lib/calc';
import { currentMonth, daysInMonth, fmtDate, monthLabel, rs, todayIso } from '../lib/format';
import { addExpense, addSettlement, deleteSettlement } from '../data/repo';
import type { PayerId } from '../data/types';
import { MonthPicker, Page } from '../components/ui';
import { IconTrash } from '../components/Icons';

export default function SettleUp() {
  const { categories, expenses, settlements, settings, month, payer, toast } = useApp();
  const r = useMemo(
    () => settleUp(categories, expenses, settlements, month, settings.splitP1),
    [categories, expenses, settlements, month, settings.splitP1],
  );
  const [custom, setCustom] = useState('');
  const [lump, setLump] = useState({ groceries: '', food: '' });
  const p2Entries = expenses.filter(inMonth(month)).filter(isBudgeted).filter((e) => e.paidBy === 'p2');

  /** Hiruni sends one total for groceries (and one for food deliveries) at the end of the month. */
  const addLump = async () => {
    const now = currentMonth();
    const date = month === now ? todayIso() : month < now ? `${month}-${daysInMonth(month)}` : `${month}-01`;
    const parts = [
      { amount: Number(lump.groceries), categoryId: 'groceries', item: `Groceries – ${payer('p2')}'s ${monthLabel(month, true)} total` },
      { amount: Number(lump.food), categoryId: 'delivery', item: `Food deliveries – ${payer('p2')}'s ${monthLabel(month, true)} total` },
    ].filter((x) => x.amount > 0);
    for (const x of parts) await addExpense({ ...x, date, paidBy: 'p2' });
    setLump({ groceries: '', food: '' });
    toast(`Added ${rs(sum(parts.map((x) => x.amount)))} paid by ${payer('p2')}`);
  };

  const owed = Math.abs(r.p2OwesP1);
  const debtor: PayerId = r.p2OwesP1 > 0 ? 'p2' : 'p1';
  const creditor: PayerId = debtor === 'p1' ? 'p2' : 'p1';
  const monthSettlements = settlements.filter((s) => s.month === month).sort((a, b) => a.date.localeCompare(b.date));

  const record = async (amount: number) => {
    if (amount <= 0) return;
    await addSettlement({ date: todayIso(), month, from: debtor, to: creditor, amount });
    setCustom('');
    toast(`Recorded: ${payer(debtor)} paid ${payer(creditor)} ${rs(amount)}`);
  };

  const row = (label: string, a: string, b: string, strong = false) => (
    <tr className={strong ? 'font-semibold' : ''}>
      <td className="py-2 pr-2 muted">{label}</td>
      <td className="tnum py-2 text-right">{a}</td>
      <td className="tnum py-2 pl-3 text-right">{b}</td>
    </tr>
  );

  return (
    <Page title="Settle up">
      <MonthPicker />

      <div className={`card text-center ${owed === 0 ? '' : 'bg-teal-50! ring-teal-200! dark:bg-teal-950/40! dark:ring-teal-900!'}`}>
        {r.sharedTotal === 0 ? (
          <p className="py-4 muted">No shared expenses in {monthLabel(month)}.</p>
        ) : owed === 0 ? (
          <p className="py-4 text-lg font-semibold">All square for {monthLabel(month)} ✅</p>
        ) : (
          <>
            <p className="text-sm muted">{monthLabel(month)}</p>
            <p className="mt-1 text-2xl font-bold">
              {payer(debtor)} owes {payer(creditor)}
            </p>
            <p className="tnum mt-1 text-4xl font-extrabold text-teal-700 dark:text-teal-400">{rs(owed)}</p>
            <button className="btn-primary mt-4 w-full" onClick={() => record(owed)}>
              Record {rs(owed)} paid
            </button>
            <div className="mt-2 flex gap-2">
              <input
                className="input"
                inputMode="numeric"
                placeholder="Part payment (Rs)"
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, ''))}
              />
              <button className="btn-ghost shrink-0" disabled={!Number(custom)} onClick={() => record(Number(custom))}>
                Record
              </button>
            </div>
          </>
        )}
      </div>

      <div className="card space-y-3">
        <div>
          <h2 className="font-semibold">{payer('p2')}'s spending · {monthLabel(month)}</h2>
          <p className="text-sm muted">
            {p2Entries.length
              ? `${rs(sum(p2Entries.map((e) => e.amount)))} logged in ${p2Entries.length} entr${p2Entries.length === 1 ? 'y' : 'ies'}.`
              : 'Nothing logged yet.'}{' '}
            When {payer('p2')} sends the month's totals, add them here.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">Groceries</span>
            <input className="input tnum" inputMode="numeric" placeholder="Rs" value={lump.groceries} onChange={(e) => setLump({ ...lump, groceries: e.target.value.replace(/[^\d]/g, '') })} />
          </label>
          <label className="block">
            <span className="label">Food deliveries</span>
            <input className="input tnum" inputMode="numeric" placeholder="Rs" value={lump.food} onChange={(e) => setLump({ ...lump, food: e.target.value.replace(/[^\d]/g, '') })} />
          </label>
        </div>
        <button className="btn-ghost w-full" disabled={!Number(lump.groceries) && !Number(lump.food)} onClick={addLump}>
          Add {payer('p2')}'s total{Number(lump.groceries) + Number(lump.food) ? ` · ${rs(Number(lump.groceries) + Number(lump.food))}` : ''}
        </button>
      </div>

      <div className="card">
        <h2 className="mb-1 font-semibold">How it's worked out</h2>
        <p className="mb-2 text-sm muted">
          All spending is split {settings.splitP1}:{100 - settings.splitP1}. Wedding-fund purchases aren't included.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide muted">
              <th />
              <th className="text-right font-medium">{payer('p1')}</th>
              <th className="pl-3 text-right font-medium">{payer('p2')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {row(`Should pay (${settings.splitP1}/${100 - settings.splitP1})`, rs(r.share.p1), rs(r.share.p2))}
            {row('Actually paid', rs(r.paid.p1), rs(r.paid.p2))}
            {row('Difference', rs(r.paid.p1 - r.share.p1), rs(r.paid.p2 - r.share.p2), true)}
          </tbody>
        </table>
        <p className="mt-2 text-sm muted">Total shared spending: {rs(r.sharedTotal)}</p>
      </div>

      {monthSettlements.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-semibold">Settlements recorded</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {monthSettlements.map((s) => (
              <li key={s.id} className="flex min-h-12 items-center justify-between gap-2">
                <span className="text-sm">
                  {fmtDate(s.date)} · {payer(s.from)} → {payer(s.to)}
                  {s.note && <span className="muted"> · {s.note}</span>}
                </span>
                <span className="flex items-center gap-1">
                  <span className="tnum whitespace-nowrap font-semibold">{rs(s.amount)}</span>
                  <button
                    className="grid h-10 w-10 place-items-center rounded-lg text-slate-400 active:bg-slate-100 dark:active:bg-slate-800"
                    aria-label="Delete settlement"
                    onClick={() => confirm('Delete this settlement?') && deleteSettlement(s.id)}
                  >
                    <IconTrash width={18} height={18} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
