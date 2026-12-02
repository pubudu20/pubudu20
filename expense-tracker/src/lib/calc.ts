import type { Category, Expense, FundEntry, PayerId, Settings, Settlement } from '../data/types';
import { addMonths, monthOf, monthsBetween } from './format';

/* ------------------------------------------------------------------ */
/* Basic filters                                                       */
/* ------------------------------------------------------------------ */

export const inMonth = (month: string) => (e: { date: string }) => monthOf(e.date) === month;

/** Expenses that count against the monthly budget (not paid from the wedding fund). */
export const isBudgeted = (e: Expense) => !e.fromWeddingFund;

export function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

export function categoryMap(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}

/* ------------------------------------------------------------------ */
/* Budget                                                              */
/* ------------------------------------------------------------------ */

export type BudgetLevel = 'ok' | 'warn' | 'over' | 'none';

/** amber from 80% of budget, red once spending goes over it. A budget of 0 means "no budget set". */
export function budgetLevel(spent: number, budget: number): BudgetLevel {
  if (budget <= 0) return 'none';
  const ratio = spent / budget;
  if (ratio > 1) return 'over';
  if (ratio >= 0.8) return 'warn';
  return 'ok';
}

export interface CategoryStatus {
  category: Category;
  spent: number;
  budget: number;
  remaining: number;
  pct: number; // 0..∞ (1 = 100%)
  level: BudgetLevel;
}

export function budgetStatus(categories: Category[], expenses: Expense[], month: string): CategoryStatus[] {
  const monthly = expenses.filter(inMonth(month)).filter(isBudgeted);
  return categories.map((category) => {
    const spent = sum(monthly.filter((e) => e.categoryId === category.id).map((e) => e.amount));
    const budget = category.budget;
    return {
      category,
      spent,
      budget,
      remaining: budget - spent,
      pct: budget > 0 ? spent / budget : 0,
      level: budgetLevel(spent, budget),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Split & settle-up                                                   */
/* ------------------------------------------------------------------ */

export interface SettleUp {
  sharedTotal: number;
  share: Record<PayerId, number>;
  paid: Record<PayerId, number>;
  /** Settlements already recorded for this month (net, p2 → p1 positive). */
  settledToP1: number;
  /**
   * What p2 still owes p1 after recorded settlements.
   * Positive → p2 owes p1. Negative → p1 owes p2. Zero → square.
   */
  p2OwesP1: number;
}

/**
 * For one month: each person's share of *shared* spending (split p1% / rest)
 * versus what each actually paid. Wedding-fund purchases are excluded — the
 * fund paid for them, not either of you.
 */
export function settleUp(
  categories: Category[],
  expenses: Expense[],
  settlements: Settlement[],
  month: string,
  splitP1: number,
): SettleUp {
  const cats = categoryMap(categories);
  const shared = expenses
    .filter(inMonth(month))
    .filter(isBudgeted)
    .filter((e) => cats.get(e.categoryId)?.kind === 'shared');

  const sharedTotal = sum(shared.map((e) => e.amount));
  const p1Share = Math.round((sharedTotal * splitP1) / 100);
  const share = { p1: p1Share, p2: sharedTotal - p1Share };
  const paid = {
    p1: sum(shared.filter((e) => e.paidBy === 'p1').map((e) => e.amount)),
    p2: sum(shared.filter((e) => e.paidBy === 'p2').map((e) => e.amount)),
  };

  const settledToP1 = sum(
    settlements
      .filter((s) => s.month === month)
      .map((s) => (s.from === 'p2' && s.to === 'p1' ? s.amount : s.from === 'p1' && s.to === 'p2' ? -s.amount : 0)),
  );

  // p1 over-paid by (paid.p1 − share.p1), which is exactly what p2 owes p1.
  const p2OwesP1 = paid.p1 - share.p1 - settledToP1;
  return { sharedTotal, share, paid, settledToP1, p2OwesP1 };
}

/* ------------------------------------------------------------------ */
/* Month totals, "my share" and savings                                */
/* ------------------------------------------------------------------ */

export interface MonthSummary {
  budgetTotal: number;
  spentTotal: number;
  sharedSpent: number;
  personalSpent: Record<PayerId, number>;
  /** Each person's share of the month: split % of shared + their own personal spending. */
  myShare: Record<PayerId, number>;
  incomeLkr: Record<PayerId, number>;
  /**
   * income − my share of spending, with each fund category's actual bills
   * replaced by its fixed monthly set-aside (the fund absorbs the lumps).
   */
  plannedSavings: Record<PayerId, number>;
  weddingFundSpent: number;
}

export function monthSummary(
  categories: Category[],
  expenses: Expense[],
  month: string,
  settings: Settings,
): MonthSummary {
  const cats = categoryMap(categories);
  const all = expenses.filter(inMonth(month));
  const monthly = all.filter(isBudgeted);

  const sharedSpent = sum(monthly.filter((e) => cats.get(e.categoryId)?.kind === 'shared').map((e) => e.amount));
  const funds = categories.filter(isFund);
  const fundIds = new Set(funds.map((c) => c.id));
  const personal = (p: PayerId, excludeFunds = false) =>
    sum(
      monthly
        .filter((e) => e.paidBy === p && cats.get(e.categoryId)?.kind !== 'shared')
        .filter((e) => !excludeFunds || !fundIds.has(e.categoryId))
        .map((e) => e.amount),
    );

  const p1SharedShare = Math.round((sharedSpent * settings.splitP1) / 100);
  const sharedShare = { p1: p1SharedShare, p2: sharedSpent - p1SharedShare };
  const personalSpent = { p1: personal('p1'), p2: personal('p2') };
  const myShare = { p1: sharedShare.p1 + personalSpent.p1, p2: sharedShare.p2 + personalSpent.p2 };

  const incomeLkr = {
    p1: Math.round(settings.incomeUsd.p1 * settings.exchangeRate),
    p2: Math.round(settings.incomeUsd.p2 * settings.exchangeRate),
  };

  // Savings use each fund's steady monthly set-aside instead of its lumpy actual bills.
  // Shared funds split the set-aside like any shared cost; personal ones are p1's.
  const sharedFunds = funds.filter((c) => c.kind === 'shared');
  const sharedFundIds = new Set(sharedFunds.map((c) => c.id));
  const sharedFundActual = sum(monthly.filter((e) => sharedFundIds.has(e.categoryId)).map((e) => e.amount));
  const smoothedShared = sharedSpent - sharedFundActual + sum(sharedFunds.map((c) => c.budget));
  const personalSetAside = sum(funds.filter((c) => c.kind !== 'shared').map((c) => c.budget));
  const p1Smoothed = Math.round((smoothedShared * settings.splitP1) / 100);
  const plannedSavings = {
    p1: incomeLkr.p1 - (p1Smoothed + personal('p1', true) + personalSetAside),
    p2: incomeLkr.p2 - (smoothedShared - p1Smoothed + personal('p2', true)),
  };

  return {
    budgetTotal: sum(categories.map((c) => c.budget)),
    spentTotal: sum(monthly.map((e) => e.amount)),
    sharedSpent,
    personalSpent,
    myShare,
    incomeLkr,
    plannedSavings,
    weddingFundSpent: sum(all.filter((e) => e.fromWeddingFund).map((e) => e.amount)),
  };
}

/* ------------------------------------------------------------------ */
/* Sinking funds (car, house, medical …)                               */
/* ------------------------------------------------------------------ */

export const isFund = (c: Category) => !!c.fund && !c.deleted;

export interface FundMonth {
  month: string;
  contribution: number;
  spent: number;
  balance: number; // closing balance
}

/**
 * Balance = opening + budget × months elapsed (start..upTo inclusive) − this category's spending since start.
 * Purchases paid from the wedding fund don't draw on the fund.
 */
export function fundLedger(category: Category, expenses: Expense[], upTo: string): FundMonth[] {
  if (!category.fund) return [];
  const { startMonth, opening } = category.fund;
  const monthly = category.budget;
  const n = monthsBetween(startMonth, upTo);
  const spend = expenses.filter((e) => e.categoryId === category.id && isBudgeted(e));
  const rows: FundMonth[] = [];
  let balance = opening;
  for (let i = 0; i < n; i++) {
    const month = addMonths(startMonth, i);
    const spent = sum(spend.filter(inMonth(month)).map((e) => e.amount));
    balance += monthly - spent;
    rows.push({ month, contribution: monthly, spent, balance });
  }
  return rows;
}

export function fundBalance(category: Category, expenses: Expense[], upTo: string): number {
  const rows = fundLedger(category, expenses, upTo);
  return rows.length ? rows[rows.length - 1].balance : (category.fund?.opening ?? 0);
}

/* ------------------------------------------------------------------ */
/* Wedding gift fund                                                   */
/* ------------------------------------------------------------------ */

export interface WeddingRow {
  id: string;
  date: string;
  label: string;
  amount: number; // signed: deposits +, spending −
  balance: number;
  kind: 'deposit' | 'withdrawal' | 'expense';
}

export function weddingLedger(opening: number, entries: FundEntry[], expenses: Expense[]): WeddingRow[] {
  const raw = [
    ...entries.map((f) => ({
      id: f.id,
      date: f.date,
      label: f.note || (f.amount >= 0 ? 'Deposit' : 'Withdrawal'),
      amount: f.amount,
      kind: (f.amount >= 0 ? 'deposit' : 'withdrawal') as WeddingRow['kind'],
    })),
    ...expenses
      .filter((e) => e.fromWeddingFund)
      .map((e) => ({ id: e.id, date: e.date, label: e.item, amount: -e.amount, kind: 'expense' as const })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  let balance = opening;
  return raw.map((r) => {
    balance += r.amount;
    return { ...r, balance };
  });
}

/* ------------------------------------------------------------------ */
/* Trends                                                              */
/* ------------------------------------------------------------------ */

/** Normal-month spending per category per month (one-offs and wedding-fund buys excluded). */
export function monthlyByCategory(expenses: Expense[], months: string[]): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const idx = new Map(months.map((m, i) => [m, i]));
  for (const e of expenses) {
    if (e.oneOff || e.fromWeddingFund) continue;
    const i = idx.get(monthOf(e.date));
    if (i === undefined) continue;
    if (!out.has(e.categoryId)) out.set(e.categoryId, months.map(() => 0));
    out.get(e.categoryId)![i] += e.amount;
  }
  return out;
}

export interface TrendFlag {
  categoryId: string;
  current: number;
  avg3: number;
  change: number; // 0.25 = +25%
}

/**
 * Flag categories whose normal (non one-off) spending this month is more than
 * `threshold` above the average of the previous 3 months. Months with nothing
 * logged at all (before you started tracking) are left out of the average
 * instead of counting as Rs 0.
 */
export function risingCategories(expenses: Expense[], month: string, threshold = 0.2): TrendFlag[] {
  const months = [addMonths(month, -3), addMonths(month, -2), addMonths(month, -1), month];
  const byCat = monthlyByCategory(expenses, months);
  const tracked = months.slice(0, 3).map((m) => expenses.some((e) => monthOf(e.date) === m));
  const trackedCount = tracked.filter(Boolean).length;
  const flags: TrendFlag[] = [];
  if (!trackedCount) return flags;
  for (const [categoryId, vals] of byCat) {
    const prior = vals.slice(0, 3).filter((_, i) => tracked[i]);
    const avg3 = sum(prior) / trackedCount;
    const current = vals[3];
    if (avg3 <= 0 || current <= 0) continue;
    const change = current / avg3 - 1;
    if (change > threshold) flags.push({ categoryId, current, avg3: Math.round(avg3), change });
  }
  return flags.sort((a, b) => b.change - a.change);
}

export function monthRange(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(end, i - count + 1));
}
