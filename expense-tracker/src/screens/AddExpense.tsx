import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context';
import { addExpense, deleteExpense, restoreExpense, updateExpense } from '../data/repo';
import type { PayerId } from '../data/types';
import { fmtDate, rs, toIso, todayIso } from '../lib/format';
import { buildItemMemory, matchItems, suggestCategory } from '../lib/suggest';
import { IconBackspace, IconTrash } from '../components/Icons';
import { Toggle } from '../components/ui';

// Date/payer stay sticky between entries, so copying a week of notebook entries is quick.
let stickyDate: string | null = null;
let stickyPayer: PayerId = 'p1';

export default function AddExpense({ editId }: { editId?: string }) {
  const { categories, expenses, settings, toast, navigate, payer, catName, setMonth } = useApp();
  const editing = editId ? expenses.find((e) => e.id === editId) : undefined;

  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [manualCat, setManualCat] = useState(!!editing);
  const [item, setItem] = useState(editing?.item ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(editing?.date ?? stickyDate ?? todayIso());
  const [paidBy, setPaidBy] = useState<PayerId>(editing?.paidBy ?? stickyPayer);
  const [oneOff, setOneOff] = useState(!!editing?.oneOff);
  const [wedding, setWedding] = useState(!!editing?.fromWeddingFund);
  const [more, setMore] = useState(!!(editing?.note || editing?.oneOff || editing?.fromWeddingFund));
  const itemRef = useRef<HTMLInputElement>(null);

  const memory = useMemo(() => buildItemMemory(expenses), [expenses]);
  const validIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);
  const suggested = useMemo(() => suggestCategory(item, memory, validIds), [item, memory, validIds]);
  const itemChips = useMemo(() => matchItems(item, memory, 8), [item, memory]);

  // Auto-pick the suggested category until the user taps one themselves.
  useEffect(() => {
    if (!manualCat && suggested) setCategoryId(suggested);
  }, [suggested, manualCat]);

  if (editId && !editing) return <div className="p-6 muted">That expense no longer exists.</div>;

  const amt = Number(amount || 0);
  const today = todayIso();
  const yesterday = toIso(new Date(Date.now() - 864e5));
  const canSave = amt > 0 && !!categoryId;

  const press = (k: string) => {
    if (k === 'del') return setAmount((a) => a.slice(0, -1));
    setAmount((a) => {
      const next = (a + k).replace(/^0+/, '');
      return next.length > 9 ? a : next;
    });
  };

  const reset = () => {
    setAmount('');
    setItem('');
    setNote('');
    setCategoryId(null);
    setManualCat(false);
    setOneOff(false);
    setWedding(false);
    setMore(false);
  };

  const save = async () => {
    if (!canSave) return;
    const payload = {
      date,
      item: item.trim() || catName(categoryId!),
      categoryId: categoryId!,
      amount: amt,
      paidBy,
      note: note.trim() || undefined,
      oneOff: oneOff || undefined,
      fromWeddingFund: wedding || undefined,
    };
    if (editing) {
      await updateExpense(editing.id, payload);
      toast('Saved changes');
      history.back();
      return;
    }
    const id = await addExpense(payload);
    stickyDate = date === today ? null : date;
    stickyPayer = paidBy;
    setMonth(date.slice(0, 7));
    toast(`Added ${rs(amt)} · ${catName(categoryId!)}`, { label: 'Undo', run: () => deleteExpense(id) });
    reset();
  };

  const remove = async () => {
    if (!editing) return;
    await deleteExpense(editing.id);
    toast('Deleted', { label: 'Undo', run: () => restoreExpense(editing.id) });
    navigate('month');
  };

  const shared = categories.filter((c) => c.kind === 'shared');
  const personal = categories.filter((c) => c.kind === 'personal');
  const chip = (id: string, name: string) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setCategoryId(id);
        setManualCat(true);
      }}
      className={`${categoryId === id ? 'chip-on' : 'chip-off'} ${categoryId !== id && suggested === id ? 'border-dashed border-teal-600!' : ''}`}
    >
      {name}
    </button>
  );

  return (
    <div className="mx-auto max-w-xl px-4 pt-safe">
      <header className="flex min-h-14 items-center justify-between gap-2 pt-3">
        <h1 className="h-title">{editing ? 'Edit expense' : 'Add expense'}</h1>
        <div className="flex rounded-xl bg-slate-200 p-1 dark:bg-slate-800" role="radiogroup" aria-label="Paid by">
          {(['p1', 'p2'] as const).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={paidBy === p}
              onClick={() => setPaidBy(p)}
              className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${paidBy === p ? 'bg-white shadow dark:bg-slate-950' : 'muted'}`}
            >
              {payer(p)}
            </button>
          ))}
        </div>
      </header>

      {/* Amount */}
      <div className="mt-1 flex items-baseline justify-between">
        <div className={`tnum text-4xl font-bold tracking-tight ${amt ? '' : 'text-slate-300 dark:text-slate-700'}`} aria-live="polite">
          {rs(amt)}
        </div>
        <span className="text-sm muted">{paidBy === 'p1' ? '' : `paid by ${payer(paidBy)}`}</span>
      </div>

      {/* Keypad */}
      <div className="mt-3 grid grid-cols-3 gap-2 select-none">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="tnum flex h-12 items-center justify-center rounded-xl bg-white text-2xl font-semibold shadow-sm ring-1 ring-slate-200 active:bg-slate-100 dark:bg-slate-900 dark:ring-slate-800 dark:active:bg-slate-800"
            aria-label={k === 'del' ? 'Delete digit' : k}
          >
            {k === 'del' ? <IconBackspace /> : k}
          </button>
        ))}
      </div>

      {/* Item */}
      <div className="mt-4">
        <input
          ref={itemRef}
          className="input"
          placeholder="What was it? (e.g. Cargills, PickMe)"
          value={item}
          onChange={(e) => setItem(e.target.value)}
          enterKeyHint="done"
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), canSave && save())}
          autoCapitalize="words"
          aria-label="Item"
        />
        {itemChips.length > 0 && (
          <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
            {itemChips.map((m) => (
              <button
                key={m.item}
                type="button"
                className="chip-off shrink-0"
                onClick={() => {
                  setItem(m.item);
                  if (validIds.has(m.categoryId)) {
                    setCategoryId(m.categoryId);
                    setManualCat(true);
                  }
                }}
              >
                {m.item}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Categories */}
      <div className="mt-3">
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide muted">Shared · {settings.splitP1}/{100 - settings.splitP1}</div>
        <div className="flex flex-wrap gap-2">{shared.map((c) => chip(c.id, c.name))}</div>
        <div className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wide muted">Personal</div>
        <div className="flex flex-wrap gap-2">{personal.map((c) => chip(c.id, c.name))}</div>
      </div>

      {/* Date */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={date === today ? 'chip-on' : 'chip-off'} onClick={() => setDate(today)}>
          Today
        </button>
        <button type="button" className={date === yesterday ? 'chip-on' : 'chip-off'} onClick={() => setDate(yesterday)}>
          Yesterday
        </button>
        <label className={`chip relative ${date !== today && date !== yesterday ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'chip-off'}`}>
          {date !== today && date !== yesterday ? fmtDate(date) : 'Pick date…'}
          <input
            type="date"
            className="absolute inset-0 opacity-0"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="Date"
          />
        </label>
      </div>

      {/* More */}
      <div className="mt-3">
        {!more ? (
          <button type="button" className="min-h-11 text-sm font-semibold text-teal-700 dark:text-teal-400" onClick={() => setMore(true)}>
            + Note, one-off, wedding fund
          </button>
        ) : (
          <div className="card mt-1 space-y-1">
            <input className="input" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
            <Toggle checked={oneOff} onChange={setOneOff} label="One-off" hint="Kept out of normal-month trends (e.g. a big repair)" />
            <Toggle checked={wedding} onChange={setWedding} label="Paid from wedding fund" hint="Deducts from the gift fund, not this month's budget" />
          </div>
        )}
      </div>

      {/* Save */}
      <div className="sticky bottom-20 z-10 -mx-4 mt-4 flex gap-2 bg-slate-50/95 px-4 pb-6 pt-2 backdrop-blur dark:bg-slate-950/95">
        {editing && (
          <button type="button" className="btn-danger w-14 px-0!" onClick={remove} aria-label="Delete expense">
            <IconTrash />
          </button>
        )}
        <button type="button" className="btn-primary flex-1 text-lg shadow-lg" disabled={!canSave} onClick={save}>
          {canSave ? `${editing ? 'Save' : 'Add'} ${rs(amt)} · ${catName(categoryId!)}` : amt ? 'Pick a category' : 'Enter an amount'}
        </button>
      </div>
    </div>
  );
}
