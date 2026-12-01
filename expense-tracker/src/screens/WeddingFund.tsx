import { useMemo, useState } from 'react';
import { useApp } from '../context';
import { weddingLedger } from '../lib/calc';
import { fmtDate, rs, todayIso } from '../lib/format';
import { addFundEntry, deleteFundEntry, saveSettings } from '../data/repo';
import { DateField, Page } from '../components/ui';
import { IconTrash } from '../components/Icons';

export default function WeddingFund() {
  const { settings, expenses, fundEntries, navigate, toast } = useApp();
  const rows = useMemo(() => weddingLedger(settings.weddingFund.opening, fundEntries, expenses), [settings.weddingFund.opening, fundEntries, expenses]);
  const balance = rows.length ? rows[rows.length - 1].balance : settings.weddingFund.opening;
  const [opening, setOpening] = useState(String(settings.weddingFund.opening || ''));
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIso());

  const add = async (sign: 1 | -1) => {
    const n = Number(amt);
    if (!n) return;
    await addFundEntry({ fund: 'wedding', date, amount: sign * n, note: note.trim() || (sign > 0 ? 'Deposit' : 'Withdrawal') });
    setAmt('');
    setNote('');
    toast(sign > 0 ? `Added ${rs(n)} to the fund` : `Took ${rs(n)} from the fund`);
  };

  return (
    <Page title="Wedding gift fund">
      <div className="card text-center">
        <p className="text-sm muted">Balance</p>
        <p className={`tnum mt-1 text-4xl font-extrabold ${balance < 0 ? 'text-red-600 dark:text-red-400' : 'text-teal-700 dark:text-teal-400'}`}>{rs(balance)}</p>
        <p className="mt-2 text-sm muted">To spend from it, add an expense and turn on "Paid from wedding fund". It won't count against the monthly budget or settle-up.</p>
      </div>

      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="opening">Opening balance (Rs)</label>
          <div className="flex gap-2">
            <input id="opening" className="input tnum" inputMode="numeric" value={opening} onChange={(e) => setOpening(e.target.value.replace(/[^\d]/g, ''))} />
            <button
              className="btn-ghost shrink-0"
              disabled={Number(opening || 0) === settings.weddingFund.opening}
              onClick={async () => {
                await saveSettings({ weddingFund: { opening: Number(opening || 0) } });
                toast('Opening balance saved');
              }}
            >
              Save
            </button>
          </div>
        </div>
        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="label">Gift received / cash taken out</span>
          <div className="grid grid-cols-2 gap-2">
            <input className="input tnum" inputMode="numeric" placeholder="Amount (Rs)" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d]/g, ''))} />
            <DateField value={date} onChange={setDate} />
          </div>
          <input className="input mt-2" placeholder="Note (e.g. Gift from Uncle Sunil)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn-primary" disabled={!Number(amt)} onClick={() => add(1)}>+ Deposit</button>
            <button className="btn-ghost" disabled={!Number(amt)} onClick={() => add(-1)}>− Withdraw</button>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">History</h2>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {[...rows].reverse().map((r) => (
            <li key={r.id} className="flex min-h-14 items-center gap-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => r.kind === 'expense' && navigate(`edit/${r.id}`)} disabled={r.kind !== 'expense'}>
                <span className="block truncate font-medium">{r.label}</span>
                <span className="text-xs muted">
                  {fmtDate(r.date)} · {r.kind === 'expense' ? 'purchase' : r.kind} · balance {rs(r.balance)}
                </span>
              </button>
              <span className={`tnum shrink-0 font-semibold ${r.amount > 0 ? 'text-teal-700 dark:text-teal-400' : ''}`}>
                {r.amount > 0 ? '+' : ''}
                {rs(r.amount)}
              </span>
              {r.kind !== 'expense' && (
                <button className="grid h-10 w-10 place-items-center rounded-lg text-slate-400" aria-label="Delete entry" onClick={() => confirm('Delete this entry?') && deleteFundEntry(r.id)}>
                  <IconTrash width={18} height={18} />
                </button>
              )}
            </li>
          ))}
          <li className="flex min-h-12 items-center justify-between text-sm muted">
            <span>Opening balance</span>
            <span className="tnum">{rs(settings.weddingFund.opening)}</span>
          </li>
        </ul>
      </div>
    </Page>
  );
}
