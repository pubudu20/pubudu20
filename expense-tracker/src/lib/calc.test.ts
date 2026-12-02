import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, defaultSettings } from '../data/defaults';
import type { Category, Expense, PayerId, Settlement } from '../data/types';
import {
  budgetLevel,
  budgetStatus,
  fundBalance,
  fundLedger,
  monthSummary,
  risingCategories,
  settleUp,
  weddingLedger,
} from './calc';

let n = 0;
const ex = (date: string, categoryId: string, amount: number, paidBy: PayerId = 'p1', extra: Partial<Expense> = {}): Expense => ({
  id: `e${++n}`,
  date,
  item: categoryId,
  categoryId,
  amount,
  paidBy,
  createdAt: n,
  updatedAt: 0,
  deleted: 0,
  dirty: 0,
  ...extra,
});
/** Built-in categories with the given ones set up as funds starting Sep 2026. */
const withFunds = (list: Category[], ids: string[] = ['car'], startMonth = '2026-09') =>
  list.map((c) => (ids.includes(c.id) ? { ...c, fund: { startMonth, opening: 0 } } : c));
const cats = withFunds(DEFAULT_CATEGORIES);
/** The original two-kind setup (fuel, car, clothes personal) — calc still supports it. */
const mixedCats = [
  ...cats.map((c) => (['fuel', 'car', 'rides', 'medical', 'misc'].includes(c.id) ? { ...c, kind: 'personal' as const } : c)),
  { ...DEFAULT_CATEGORIES[0], id: 'clothes', name: 'Clothes & personal', kind: 'personal' as const, budget: 8000 },
];
const settings = defaultSettings();
const car = cats.find((c) => c.id === 'car')!;

describe('budgetLevel', () => {
  it('is ok below 80%', () => expect(budgetLevel(7999, 10000)).toBe('ok'));
  it('turns amber at exactly 80%', () => expect(budgetLevel(8000, 10000)).toBe('warn'));
  it('stays amber at exactly 100%', () => expect(budgetLevel(10000, 10000)).toBe('warn'));
  it('turns red once over', () => expect(budgetLevel(10001, 10000)).toBe('over'));
  it('treats a zero budget as "no budget set", never over', () => {
    expect(budgetLevel(5000, 0)).toBe('none');
    expect(budgetLevel(0, 0)).toBe('none');
  });
});

describe('budgetStatus', () => {
  it('sums only the selected month and excludes wedding-fund purchases', () => {
    const list = [
      ex('2026-11-02', 'groceries', 30000),
      ex('2026-11-20', 'groceries', 20000, 'p2'),
      ex('2026-10-31', 'groceries', 99999),
      ex('2026-11-13', 'groceries', 145000, 'p1', { fromWeddingFund: true }),
    ];
    const g = budgetStatus(cats, list, '2026-11').find((s) => s.category.id === 'groceries')!;
    expect(g.spent).toBe(50000);
    expect(g.remaining).toBe(10000);
    expect(g.level).toBe('warn'); // 50k / 60k = 83%
  });
});

describe('settleUp (70/30)', () => {
  it('splits shared costs 70/30 and works out who owes whom', () => {
    // Shared: 100,000 total; p1 paid 60,000, p2 paid 40,000.
    // p1 should pay 70,000 → p1 under-paid by 10,000 → p1 owes p2 10,000.
    const list = [ex('2026-11-01', 'rent', 60000, 'p1'), ex('2026-11-05', 'groceries', 40000, 'p2')];
    const r = settleUp(cats, list, [], '2026-11', 70);
    expect(r.sharedTotal).toBe(100000);
    expect(r.share).toEqual({ p1: 70000, p2: 30000 });
    expect(r.paid).toEqual({ p1: 60000, p2: 40000 });
    expect(r.p2OwesP1).toBe(-10000);
  });

  it('p2 owes p1 when p1 paid everything', () => {
    const list = [ex('2026-11-01', 'rent', 70000), ex('2026-11-02', 'groceries', 30000)];
    expect(settleUp(cats, list, [], '2026-11', 70).p2OwesP1).toBe(30000);
  });

  it('ignores personal costs and wedding-fund purchases (if personal categories exist)', () => {
    const list = [
      ex('2026-11-01', 'groceries', 10000, 'p1'),
      ex('2026-11-02', 'fuel', 50000, 'p1'), // personal: 100% payer's
      ex('2026-11-03', 'clothes', 9000, 'p2'), // personal
      ex('2026-11-04', 'house', 145000, 'p1', { fromWeddingFund: true }),
    ];
    const r = settleUp(mixedCats, list, [], '2026-11', 70);
    expect(r.sharedTotal).toBe(10000);
    expect(r.p2OwesP1).toBe(3000);
  });

  it('subtracts recorded settlements for that month only', () => {
    const list = [ex('2026-11-01', 'rent', 70000), ex('2026-11-02', 'groceries', 30000)];
    const s = (month: string, from: PayerId, to: PayerId, amount: number): Settlement => ({
      id: `s${month}${amount}`, date: '2026-12-01', month, from, to, amount, updatedAt: 0, deleted: 0, dirty: 0,
    });
    expect(settleUp(cats, list, [s('2026-11', 'p2', 'p1', 10000)], '2026-11', 70).p2OwesP1).toBe(20000);
    expect(settleUp(cats, list, [s('2026-11', 'p2', 'p1', 30000)], '2026-11', 70).p2OwesP1).toBe(0);
    expect(settleUp(cats, list, [s('2026-10', 'p2', 'p1', 30000)], '2026-11', 70).p2OwesP1).toBe(30000);
    // over-settling flips the direction
    expect(settleUp(cats, list, [s('2026-11', 'p2', 'p1', 35000)], '2026-11', 70).p2OwesP1).toBe(-5000);
  });

  it('rounds shares to whole rupees without losing a rupee', () => {
    const r = settleUp(cats, [ex('2026-11-01', 'groceries', 1001)], [], '2026-11', 70);
    expect(r.share.p1 + r.share.p2).toBe(1001);
  });

  it('respects a different split', () => {
    const r = settleUp(cats, [ex('2026-11-01', 'groceries', 10000, 'p2')], [], '2026-11', 50);
    expect(r.p2OwesP1).toBe(-5000);
  });
});

describe('monthSummary', () => {
  it('smooths every fund category: house + car actuals replaced by their set-asides', () => {
    const two = withFunds(DEFAULT_CATEGORIES, ['car', 'house']);
    const list = [ex('2026-11-01', 'rent', 70000), ex('2026-11-02', 'house', 40000), ex('2026-11-29', 'car', 87300)];
    const s = monthSummary(two, list, '2026-11', settings);
    expect(s.sharedSpent).toBe(197300);
    // smoothed = 70,000 + 10,000 (house) + 25,000 (car) = 105,000 → 73,500 / 31,500
    expect(s.plannedSavings).toEqual({ p1: 837500 - 73500, p2: 402000 - 31500 });
  });

  it('all-shared: splits everything 70/30 and smooths car repairs into the 25k set-aside', () => {
    const list = [
      ex('2026-11-01', 'rent', 70000, 'p1'),
      ex('2026-11-02', 'groceries', 30000, 'p2'),
      ex('2026-11-29', 'car', 87300, 'p1', { oneOff: true }),
    ];
    const s = monthSummary(cats, list, '2026-11', settings);
    expect(s.sharedSpent).toBe(187300);
    expect(s.myShare).toEqual({ p1: 131110, p2: 56190 });
    // smoothed shared = 100,000 + 25,000 set-aside = 125,000 → 87,500 / 37,500
    expect(s.plannedSavings).toEqual({ p1: 837500 - 87500, p2: 402000 - 37500 });
  });

  it('with personal categories: computes each person’s share and planned savings', () => {
    const list = [
      ex('2026-11-01', 'rent', 70000, 'p1'),
      ex('2026-11-02', 'groceries', 30000, 'p2'),
      ex('2026-11-03', 'fuel', 20000, 'p1'),
      ex('2026-11-04', 'clothes', 5000, 'p2'),
      ex('2026-11-05', 'car', 80000, 'p1'), // big repair: replaced by the 25k set-aside in savings
    ];
    const s = monthSummary(mixedCats, list, '2026-11', settings);
    expect(s.sharedSpent).toBe(100000);
    expect(s.myShare.p1).toBe(70000 + 20000 + 80000);
    expect(s.myShare.p2).toBe(30000 + 5000);
    expect(s.incomeLkr).toEqual({ p1: 2500 * 335, p2: 1200 * 335 });
    expect(s.plannedSavings.p1).toBe(837500 - (70000 + 20000 + 25000));
    expect(s.plannedSavings.p2).toBe(402000 - 35000);
    expect(s.spentTotal).toBe(205000);
  });
});

describe('funds (sinking funds)', () => {
  it('car fund accrues its 25k budget each month and is drawn down by repairs', () => {
    const list = [ex('2026-10-10', 'car', 14500), ex('2026-11-11', 'car', 68000, 'p1', { oneOff: true }), ex('2026-11-12', 'house', 9999)];
    const rows = fundLedger(car, list, '2026-12');
    expect(rows.map((r) => r.month)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']);
    expect(rows.map((r) => r.balance)).toEqual([25000, 35500, -7500, 17500]);
    expect(fundBalance(car, list, '2026-12')).toBe(17500);
  });

  it('includes the opening balance and ignores repairs before the start month', () => {
    const c = { ...car, fund: { opening: 100000, startMonth: '2026-11' } };
    const list = [ex('2026-10-01', 'car', 50000), ex('2026-11-05', 'car', 30000)];
    expect(fundBalance(c, list, '2026-11')).toBe(100000 + 25000 - 30000);
  });

  it('returns the opening balance before the fund starts', () => {
    const c = { ...car, fund: { opening: 5000, startMonth: '2027-01' } };
    expect(fundBalance(c, [], '2026-12')).toBe(5000);
  });

  it('does not draw down for repairs paid from the wedding fund', () => {
    const list = [ex('2026-09-10', 'car', 10000, 'p1', { fromWeddingFund: true })];
    expect(fundBalance(car, list, '2026-09')).toBe(25000);
  });

  it('works for any category, using its budget as the monthly set-aside', () => {
    const house = withFunds(DEFAULT_CATEGORIES, ['house'], '2026-10').find((c) => c.id === 'house')!; // 10,000/month
    const list = [ex('2026-10-04', 'house', 25450), ex('2026-10-31', 'house', 15550), ex('2026-11-19', 'house', 280)];
    expect(fundLedger(house, list, '2026-12').map((r) => r.balance)).toEqual([-31000, -21280, -11280]);
  });

  it('a category that is not a fund has no ledger', () => {
    expect(fundLedger(DEFAULT_CATEGORIES.find((c) => c.id === 'fuel')!, [], '2026-12')).toEqual([]);
  });
});

describe('wedding fund', () => {
  it('keeps a running balance of deposits, withdrawals and purchases', () => {
    const rows = weddingLedger(
      600000,
      [{ id: 'f1', fund: 'wedding', date: '2026-10-20', amount: 25000, note: 'Gift', updatedAt: 0, deleted: 0, dirty: 0 }],
      [ex('2026-11-13', 'house', 145000, 'p1', { fromWeddingFund: true }), ex('2026-11-14', 'house', 999)],
    );
    expect(rows.map((r) => r.balance)).toEqual([625000, 480000]);
  });
});

describe('risingCategories', () => {
  it('ignores months before tracking started', () => {
    const list = [
      ex('2026-10-01', 'rent', 70000),
      ex('2026-11-01', 'rent', 70000),
      ex('2026-10-05', 'rides', 1000),
      ex('2026-11-05', 'rides', 1500),
    ];
    expect(risingCategories(list, '2026-11').map((f) => [f.categoryId, f.avg3])).toEqual([['rides', 1000]]);
  });

  it('flags >20% above the previous 3-month average, ignoring one-offs', () => {
    const list = [
      ex('2026-08-05', 'dining', 10000),
      ex('2026-09-05', 'dining', 10000),
      ex('2026-10-05', 'dining', 10000),
      ex('2026-11-05', 'dining', 13000), // +30%
      ex('2026-08-05', 'fuel', 20000),
      ex('2026-09-05', 'fuel', 20000),
      ex('2026-10-05', 'fuel', 20000),
      ex('2026-11-05', 'fuel', 23000), // +15%: not flagged
      ex('2026-08-05', 'car', 10000),
      ex('2026-09-05', 'car', 10000),
      ex('2026-10-05', 'car', 10000),
      ex('2026-11-05', 'car', 10000),
      ex('2026-11-06', 'car', 90000, 'p1', { oneOff: true }), // one-off: ignored
    ];
    const flags = risingCategories(list, '2026-11');
    expect(flags.map((f) => f.categoryId)).toEqual(['dining']);
    expect(flags[0].change).toBeCloseTo(0.3);
  });
});
