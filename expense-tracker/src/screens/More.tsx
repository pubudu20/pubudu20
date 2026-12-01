import { useApp } from '../context';
import { carFundBalance, weddingLedger } from '../lib/calc';
import { currentMonth, rs } from '../lib/format';
import { Page } from '../components/ui';
import { IconBulb, IconCar, IconFile, IconGear, IconGift, IconNext } from '../components/Icons';

export default function More() {
  const { settings, expenses, fundEntries } = useApp();
  const car = carFundBalance(settings, expenses, currentMonth());
  const wl = weddingLedger(settings.weddingFund.opening, fundEntries, expenses);
  const wedding = wl.length ? wl[wl.length - 1].balance : settings.weddingFund.opening;

  const items = [
    { route: 'insights', label: 'Insights', sub: 'Plain-English notes on the month', Icon: IconBulb },
    { route: 'car', label: 'Car fund', sub: `Balance ${rs(car)}`, Icon: IconCar },
    { route: 'wedding', label: 'Wedding gift fund', sub: `Balance ${rs(wedding)}`, Icon: IconGift },
    { route: 'data', label: 'Import / export CSV', sub: 'Bring in your spreadsheet, back up', Icon: IconFile },
    { route: 'settings', label: 'Settings', sub: 'Rate, incomes, split, categories, theme', Icon: IconGear },
  ];
  return (
    <Page title="More">
      <ul className="card divide-y divide-slate-100 p-0! dark:divide-slate-800">
        {items.map(({ route, label, sub, Icon }) => (
          <li key={route}>
            <a href={`#/${route}`} className="flex min-h-16 items-center gap-4 px-4 active:bg-slate-50 dark:active:bg-slate-800">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                <Icon />
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="text-sm muted">{sub}</span>
              </span>
              <IconNext className="text-slate-400" />
            </a>
          </li>
        ))}
      </ul>
    </Page>
  );
}
