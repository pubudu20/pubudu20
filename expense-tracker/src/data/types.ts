/**
 * Data model.
 *
 * Every synced record carries:
 *  - `id`        a UUID generated on the device (so two phones never collide)
 *  - `updatedAt` ms timestamp, used for last-write-wins when syncing
 *  - `deleted`   0/1 soft-delete flag (a delete must propagate to the other phone)
 *  - `dirty`     0/1, set on every local write, cleared once pushed to the server
 *
 * Dates are stored as ISO `YYYY-MM-DD` strings (local calendar date, no timezone),
 * months as `YYYY-MM`. Amounts are whole rupees (LKR) as integers.
 */

export type PayerId = 'p1' | 'p2';
export type CategoryKind = 'shared' | 'personal';

export interface SyncFields {
  id: string;
  updatedAt: number;
  deleted: 0 | 1;
  dirty: 0 | 1;
}

export interface Category extends SyncFields {
  name: string;
  kind: CategoryKind;
  /** Monthly budget in LKR. For a fund category this is also the monthly set-aside. */
  budget: number;
  order: number;
  /**
   * Sinking fund: the budget accrues into a balance every month from `startMonth`,
   * and spending in this category draws it down (e.g. car repairs, house maintenance).
   */
  fund?: { startMonth: string; opening: number };
}

export interface Expense extends SyncFields {
  date: string; // YYYY-MM-DD
  item: string;
  categoryId: string;
  amount: number; // LKR, whole rupees
  paidBy: PayerId;
  note?: string;
  /** Excluded from "normal month" trends. */
  oneOff?: boolean;
  /** Paid from the wedding-gift fund: not counted in budgets or settle-up. */
  fromWeddingFund?: boolean;
  /** Seeded demo row, removable with "Clear sample data". */
  sample?: boolean;
  createdAt: number;
}

export interface Settlement extends SyncFields {
  date: string;
  /** The month this settlement squares up. */
  month: string; // YYYY-MM
  from: PayerId;
  to: PayerId;
  amount: number;
  note?: string;
  sample?: boolean;
}

/** Manual movements on the wedding-gift fund (deposits are +, withdrawals are −). */
export interface FundEntry extends SyncFields {
  fund: 'wedding';
  date: string;
  amount: number;
  note: string;
  sample?: boolean;
}

export interface Settings {
  id: 'app';
  payerNames: Record<PayerId, string>;
  /** Monthly incomes in USD. */
  incomeUsd: Record<PayerId, number>;
  /** LKR per 1 USD. */
  exchangeRate: number;
  /** Percentage of shared costs carried by p1 (p2 carries the rest). */
  splitP1: number;
  /** v1–v3 only: the single car fund. Moved onto the category's `fund` in v4. */
  carFund?: {
    categoryId: string;
    monthly: number;
    startMonth: string; // YYYY-MM, first month that accrues
    opening: number;
  };
  weddingFund: { opening: number };
  updatedAt: number;
  dirty: 0 | 1;
}
