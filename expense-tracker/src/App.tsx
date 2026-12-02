import { useCallback, useMemo, useRef, useState } from 'react';
import { AppCtx, type Ctx } from './context';
import { useAppData } from './data/hooks';
import { currentMonth } from './lib/format';
import { navigate, useHashRoute } from './router';
import { IconCalendar, IconChart, IconMenu, IconPlus, IconScale } from './components/Icons';
import AddExpense from './screens/AddExpense';
import MonthView from './screens/MonthView';
import SettleUp from './screens/SettleUp';
import Trends from './screens/Trends';
import More from './screens/More';
import Insights from './screens/Insights';
import Funds from './screens/Funds';
import WeddingFund from './screens/WeddingFund';
import ImportExport from './screens/ImportExport';
import SettingsScreen from './screens/Settings';

const tabs = [
  { route: 'month', label: 'Month', Icon: IconCalendar },
  { route: 'trends', label: 'Trends', Icon: IconChart },
  { route: 'add', label: 'Add', Icon: IconPlus, primary: true },
  { route: 'settle', label: 'Settle', Icon: IconScale },
  { route: 'more', label: 'More', Icon: IconMenu },
];
const moreRoutes = ['more', 'insights', 'funds', 'car', 'wedding', 'data', 'settings'];

export default function App() {
  const data = useAppData();
  const route = useHashRoute();
  const [month, setMonth] = useState(currentMonth);
  const [toastState, setToast] = useState<{ msg: string; action?: { label: string; run: () => void } } | null>(null);
  const timer = useRef<number>(undefined);

  const toast = useCallback<Ctx['toast']>((msg, action) => {
    setToast({ msg, action });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), action ? 5000 : 2500);
  }, []);

  const ctx = useMemo<Ctx | null>(() => {
    if (!data) return null;
    const byId = new Map(data.allCategories.map((c) => [c.id, c]));
    return {
      ...data,
      month,
      setMonth,
      navigate,
      toast,
      cat: (id) => byId.get(id),
      catName: (id) => {
        const c = byId.get(id);
        return c ? (c.deleted ? `${c.name} (deleted)` : c.name) : 'Unknown';
      },
      payer: (p) => data.settings.payerNames[p],
    };
  }, [data, month, toast]);

  if (!ctx) return <div className="grid min-h-screen place-items-center muted">Loading…</div>;

  const [base, param] = route.split('/');
  let screen;
  switch (base) {
    case 'month': screen = <MonthView />; break;
    case 'settle': screen = <SettleUp />; break;
    case 'trends': screen = <Trends />; break;
    case 'more': screen = <More />; break;
    case 'insights': screen = <Insights />; break;
    case 'car': screen = <Funds key="car" id="car" />; break;
    case 'funds': screen = <Funds key={param ?? 'all'} id={param} />; break;
    case 'wedding': screen = <WeddingFund />; break;
    case 'data': screen = <ImportExport />; break;
    case 'settings': screen = <SettingsScreen />; break;
    case 'edit': screen = <AddExpense key={param} editId={param} />; break;
    default: screen = <AddExpense key="new" />;
  }
  const activeTab = moreRoutes.includes(base) ? 'more' : base === 'edit' ? 'month' : base || 'add';

  return (
    <AppCtx.Provider value={ctx}>
      <main className="min-h-screen pb-28">{screen}</main>

      {toastState && (
        <div className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 pb-safe">
          <div className="flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-xl dark:bg-slate-100 dark:text-slate-900">
            <span className="text-sm">{toastState.msg}</span>
            {toastState.action && (
              <button
                className="min-h-10 rounded-lg px-2 font-semibold text-teal-300 dark:text-teal-700"
                onClick={() => {
                  toastState.action!.run();
                  setToast(null);
                }}
              >
                {toastState.action.label}
              </button>
            )}
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur pb-safe dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {tabs.map(({ route: r, label, Icon, primary }) => {
            const active = activeTab === r;
            return primary ? (
              <a key={r} href={`#/${r}`} className="flex flex-col items-center justify-center py-1.5" aria-label="Add expense">
                <span className={`grid h-14 w-14 -translate-y-3 place-items-center rounded-full shadow-lg ${active ? 'bg-teal-700 dark:bg-teal-500' : 'bg-teal-600'} text-white`}>
                  <Icon width={30} height={30} strokeWidth={2.5} />
                </span>
              </a>
            ) : (
              <a
                key={r}
                href={`#/${r}`}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium ${active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'}`}
              >
                <Icon />
                {label}
              </a>
            );
          })}
        </div>
      </nav>
    </AppCtx.Provider>
  );
}
