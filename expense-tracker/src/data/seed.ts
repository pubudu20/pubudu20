import type { Expense, FundEntry, PayerId, Settlement } from './types';
import { addMonths, currentMonth, uid } from '../lib/format';
import { settleUp } from '../lib/calc';
import { DEFAULT_CATEGORIES } from './defaults';

export const SAMPLE_WEDDING_OPENING = 600000;

type Row = [day: number, item: string, categoryId: string, amount: number, paidBy: PayerId, extra?: Partial<Expense>];

/**
 * Demo data: a full sample month for last month (November when first opened in
 * December) plus two lighter months before it so Trends has something to show.
 * Every row is flagged `sample: true` so "Clear sample data" can remove it.
 */
export function buildSampleData(now = currentMonth()) {
  const m1 = addMonths(now, -1); // e.g. November
  const m2 = addMonths(now, -2);
  const m3 = addMonths(now, -3);

  const full: Row[] = [
    [1, 'Rent', 'rent', 70000, 'p1'],
    [2, 'Cargills', 'groceries', 8450, 'p1'],
    [3, 'PickMe', 'rides', 640, 'p1'],
    [3, 'Fuel - IOC', 'fuel', 9000, 'p1'],
    [4, 'Dialog fibre', 'utilities', 4990, 'p1'],
    [5, 'Keells', 'groceries', 6320, 'p2'],
    [6, 'Dinner at Ministry of Crab', 'dining', 18500, 'p1', { note: 'Anniversary 🎉' }],
    [7, 'Vegetables - pola', 'groceries', 2850, 'p2'],
    [8, 'Pharmacy', 'medical', 1850, 'p2'],
    [9, 'CEB electricity', 'utilities', 5200, 'p1'],
    [10, 'PickMe', 'rides', 920, 'p2'],
    [11, 'Wingroad gearbox repair', 'car', 45000, 'p1', { oneOff: true, note: 'Gearbox rebuild at the garage' }],
    [12, 'Cargills', 'groceries', 11200, 'p1'],
    [13, 'Washing machine', 'house', 145000, 'p1', { fromWeddingFund: true, note: 'Samsung 8kg' }],
    [14, 'Kottu & coffee', 'dining', 3400, 'p2'],
    [15, 'Fuel - IOC', 'fuel', 8500, 'p1'],
    [16, 'Water bill', 'utilities', 1450, 'p2'],
    [17, 'Birthday gift for Amma', 'gifts', 6500, 'p2'],
    [18, 'PickMe', 'rides', 1150, 'p1'],
    [19, 'Arpico', 'groceries', 9800, 'p2'],
    [20, 'Cleaning supplies', 'house', 2400, 'p2'],
    [21, 'Pizza night', 'dining', 7200, 'p1'],
    [22, 'Haircut', 'clothes', 1500, 'p1'],
    [23, 'Bus & tolls', 'rides', 1800, 'p1'],
    [24, 'Cargills', 'groceries', 7650, 'p1'],
    [26, 'Dinner date', 'dining', 9800, 'p2'],
    [27, 'PickMe', 'rides', 2100, 'p2'],
    [28, 'Saree for wedding', 'clothes', 9500, 'p2'],
  ];

  const light = (shift: number): Row[] => [
    [1, 'Rent', 'rent', 70000, 'p1'],
    [3, 'Cargills', 'groceries', 14200 + shift, 'p1'],
    [5, 'Fuel - IOC', 'fuel', 12000, 'p1'],
    [8, 'Dialog fibre', 'utilities', 4990, 'p1'],
    [9, 'CEB electricity', 'utilities', 4800 + shift / 10, 'p2'],
    [10, 'Keells', 'groceries', 12900, 'p2'],
    [12, 'Dinner out', 'dining', 9500 + shift / 2, 'p1'],
    [14, 'PickMe', 'rides', 1600, 'p2'],
    [16, 'Fuel - IOC', 'fuel', 11000 + shift / 5, 'p1'],
    [18, 'Car service', 'car', 14500, 'p1'],
    [20, 'Arpico', 'groceries', 15600, 'p2'],
    [22, 'Lunch out', 'dining', 6400, 'p2'],
    [25, 'Cargills', 'groceries', 11800, 'p1'],
    [27, 'Pharmacy', 'medical', 1200, 'p1'],
  ];

  let t = Date.now() - 1000 * 60 * 60 * 24 * 120;
  const toExpense = (month: string) => (r: Row): Expense => ({
    id: uid(),
    date: `${month}-${String(r[0]).padStart(2, '0')}`,
    item: r[1],
    categoryId: r[2],
    amount: Math.round(r[3]),
    paidBy: r[4],
    ...r[5],
    sample: true,
    createdAt: (t += 60_000),
    updatedAt: 0,
    deleted: 0,
    dirty: 1,
  });

  const expenses = [...light(0).map(toExpense(m3)), ...light(1500).map(toExpense(m2)), ...full.map(toExpense(m1))];

  // The month before last is already squared up, so you can see a recorded settlement.
  const owed = settleUp(DEFAULT_CATEGORIES, expenses, [], m2, 70).p2OwesP1;
  const settlements: Settlement[] = [
    { id: uid(), date: `${addMonths(m2, 1)}-02`, month: m2, from: owed >= 0 ? 'p2' : 'p1', to: owed >= 0 ? 'p1' : 'p2', amount: Math.abs(owed), note: 'Bank transfer', sample: true, updatedAt: 0, deleted: 0, dirty: 1 },
  ];

  const fundEntries: FundEntry[] = [
    { id: uid(), fund: 'wedding', date: `${m2}-20`, amount: 25000, note: 'Late gift from Uncle Sunil', sample: true, updatedAt: 0, deleted: 0, dirty: 1 },
  ];

  return { expenses, settlements, fundEntries, weddingOpening: SAMPLE_WEDDING_OPENING, carStart: m3 };
}
