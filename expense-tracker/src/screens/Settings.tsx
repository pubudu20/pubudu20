import { useEffect, useState } from 'react';
import { useApp } from '../context';
import { addCategory, deleteCategory, eraseEverything, moveCategory, saveCategory, saveSettings } from '../data/repo';
import type { Category, Settings as S } from '../data/types';
import { currentMonth, rs } from '../lib/format';
import { sum } from '../lib/calc';
import { Page, Toggle } from '../components/ui';
import { SyncSettings, syncConfigured } from '../components/Sync';
import { syncStore } from '../data/cloud';

const syncSignedIn = () => !["off", "signed-out"].includes(syncStore.get().state);
import { IconDown, IconTrash, IconUp } from '../components/Icons';

type Theme = 'system' | 'light' | 'dark';
function applyTheme(t: Theme) {
  try {
    localStorage.setItem('theme', t);
  } catch {
    /* private mode */
  }
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

function NumField({ label, value, onSave, suffix, step }: { label: string; value: number; onSave: (n: number) => void; suffix?: string; step?: string }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input
          className="input tnum pr-14"
          inputMode="decimal"
          step={step}
          value={v}
          onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ''))}
          onBlur={() => {
            const n = Number(v);
            if (Number.isFinite(n) && n !== value) onSave(n);
            else setV(String(value));
          }}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm muted">{suffix}</span>}
      </div>
    </label>
  );
}

function CategoryRow({ c, first, last }: { c: Category; first: boolean; last: boolean }) {
  const [name, setName] = useState(c.name);
  const [budget, setBudget] = useState(String(c.budget));
  useEffect(() => {
    setName(c.name);
    setBudget(String(c.budget));
  }, [c.name, c.budget]);
  const { expenses } = useApp();
  const commit = (changes: Partial<Category>) => saveCategory({ ...c, ...changes });
  return (
    <li className="space-y-2 py-3">
      <div className="flex gap-2">
        <input className="input" value={name} aria-label="Category name" onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== c.name && commit({ name: name.trim() })} />
        <button className="grid w-11 shrink-0 place-items-center rounded-xl bg-slate-100 disabled:opacity-30 dark:bg-slate-800" disabled={first} onClick={() => moveCategory(c.id, -1)} aria-label="Move up">
          <IconUp />
        </button>
        <button className="grid w-11 shrink-0 place-items-center rounded-xl bg-slate-100 disabled:opacity-30 dark:bg-slate-800" disabled={last} onClick={() => moveCategory(c.id, 1)} aria-label="Move down">
          <IconDown />
        </button>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            className="input tnum pl-10"
            inputMode="numeric"
            value={budget}
            aria-label={c.fund ? 'Monthly set-aside' : 'Monthly budget'}
            onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ''))}
            onBlur={() => Number(budget) !== c.budget && commit({ budget: Number(budget || 0) })}
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm muted">Rs</span>
        </div>
        <button
          className="grid w-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-300"
          aria-label={`Delete ${c.name}`}
          onClick={() => confirm(`Delete "${c.name}"? Past expenses keep it as their category.`) && deleteCategory(c.id)}
        >
          <IconTrash width={18} height={18} />
        </button>
      </div>
      <Toggle
        checked={!!c.fund}
        onChange={(on) => {
          if (on) {
            const first = expenses.filter((e) => e.categoryId === c.id).map((e) => e.date.slice(0, 7)).sort()[0];
            commit({ fund: { startMonth: first && first < currentMonth() ? first : currentMonth(), opening: 0 } });
          } else if (confirm(`Stop treating "${c.name}" as a fund? Its balance won't be shown any more.`)) commit({ fund: undefined });
        }}
        label="Fund"
        hint={c.fund ? 'The budget above is set aside every month; spending is taken from the fund' : undefined}
      />
      {c.fund && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">Fund starts from</span>
            <input
              className="input"
              type="month"
              value={c.fund.startMonth}
              onChange={(e) => e.target.value && commit({ fund: { ...c.fund!, startMonth: e.target.value } })}
            />
          </label>
          <NumField label="Opening balance" suffix="Rs" value={c.fund.opening} onSave={(n) => commit({ fund: { ...c.fund!, opening: n } })} />
        </div>
      )}
    </li>
  );
}

export default function Settings() {
  const { settings, categories, toast } = useApp();
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('theme') as Theme) || 'system';
    } catch {
      return 'system';
    }
  });
  const [newCat, setNewCat] = useState({ name: '', budget: '' });
  const save = (c: Partial<S>) => saveSettings(c).then(() => toast('Saved'));

  return (
    <Page title="Settings">
      <SyncSettings />

      <section className="card space-y-3">
        <h2 className="font-semibold">People & money</h2>
        <div className="grid grid-cols-2 gap-3">
          {(['p1', 'p2'] as const).map((p) => (
            <label key={p} className="block">
              <span className="label">{p === 'p1' ? 'Person 1' : 'Person 2'}</span>
              <input
                className="input"
                defaultValue={settings.payerNames[p]}
                onBlur={(e) => e.target.value.trim() && e.target.value !== settings.payerNames[p] && save({ payerNames: { ...settings.payerNames, [p]: e.target.value.trim() } })}
              />
            </label>
          ))}
          <NumField label={`${settings.payerNames.p1}'s income`} suffix="USD" value={settings.incomeUsd.p1} onSave={(n) => save({ incomeUsd: { ...settings.incomeUsd, p1: n } })} />
          <NumField label={`${settings.payerNames.p2}'s income`} suffix="USD" value={settings.incomeUsd.p2} onSave={(n) => save({ incomeUsd: { ...settings.incomeUsd, p2: n } })} />
          <NumField label="Exchange rate" suffix="LKR/$" value={settings.exchangeRate} onSave={(n) => n > 0 && save({ exchangeRate: n })} />
          <NumField
            label={`${settings.payerNames.p1}'s share`}
            suffix="%"
            value={settings.splitP1}
            onSave={(n) => n >= 0 && n <= 100 && save({ splitP1: n })}
          />
        </div>
        <p className="text-sm muted">
          Incomes: {rs(settings.incomeUsd.p1 * settings.exchangeRate)} + {rs(settings.incomeUsd.p2 * settings.exchangeRate)} a month. Split{' '}
          {settings.splitP1}:{100 - settings.splitP1}.
        </p>
      </section>

      <section className="card">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Categories & budgets</h2>
          <span className="tnum text-sm muted">{rs(sum(categories.map((c) => c.budget)))}/mo</span>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {categories.map((c, i) => (
            <CategoryRow key={c.id} c={c} first={i === 0} last={i === categories.length - 1} />
          ))}
        </ul>
        <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
          <span className="label">Add a category</span>
          <input className="input" placeholder="Name" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <div className="flex gap-2">
            <input className="input tnum" inputMode="numeric" placeholder="Budget (Rs)" value={newCat.budget} onChange={(e) => setNewCat({ ...newCat, budget: e.target.value.replace(/[^\d]/g, '') })} />
          </div>
          <button
            className="btn-primary w-full"
            disabled={!newCat.name.trim()}
            onClick={async () => {
              await addCategory({ name: newCat.name.trim(), kind: 'shared', budget: Number(newCat.budget || 0) });
              setNewCat({ name: '', budget: '' });
              toast('Category added');
            }}
          >
            Add category
          </button>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Appearance</h2>
        <div className="grid grid-cols-3 gap-2">
          {(['system', 'light', 'dark'] as const).map((t) => (
            <button
              key={t}
              className={theme === t ? 'btn-primary' : 'btn-ghost'}
              onClick={() => {
                setTheme(t);
                applyTheme(t);
              }}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Data</h2>
        <p className="text-sm muted">Everything is stored on this phone and works offline; with sync on, it's also kept in your household's Supabase account. Export a CSV now and then as a backup.</p>
        <button
          className="btn-danger w-full"
          onClick={() => confirm(syncConfigured && syncSignedIn() ? 'Erase everything on THIS phone? It will download the household data again while you are signed in to sync. To start completely fresh, sign out first.' : 'Erase ALL expenses, settings and categories on this phone? This cannot be undone.') && confirm('Really erase everything?') && eraseEverything()}
        >
          Erase everything
        </button>
      </section>
      <p className="pb-4 text-center text-xs muted">Household Expenses · v1.0</p>
    </Page>
  );
}
