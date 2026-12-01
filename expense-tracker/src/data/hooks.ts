import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from './db';
import type { Category, Expense, FundEntry, Settings, Settlement } from './types';

/** All live (non-deleted) data. Small enough (a few thousand rows/year) to keep in memory. */
export interface AppData {
  settings: Settings;
  categories: Category[]; // active, ordered
  allCategories: Category[]; // including deleted, for labelling old expenses
  expenses: Expense[];
  settlements: Settlement[];
  fundEntries: FundEntry[];
  hasSample: boolean;
}

export function useAppData(): AppData | undefined {
  const settings = useLiveQuery(() => db.settings.get('app'));
  const allCategories = useLiveQuery(() => db.categories.orderBy('order').toArray());
  const expenses = useLiveQuery(() => db.expenses.orderBy('date').filter((e) => !e.deleted).toArray());
  const settlements = useLiveQuery(() => db.settlements.filter((s) => !s.deleted).toArray());
  const fundEntries = useLiveQuery(() => db.fundEntries.filter((f) => !f.deleted).toArray());
  const hasSample = useLiveQuery(async () => !!(await db.meta.get('hasSample'))?.value);

  return useMemo(() => {
    if (!settings || !allCategories || !expenses || !settlements || !fundEntries || hasSample === undefined) return undefined;
    return {
      settings,
      allCategories,
      categories: allCategories.filter((c) => !c.deleted),
      expenses,
      settlements,
      fundEntries,
      hasSample,
    };
  }, [settings, allCategories, expenses, settlements, fundEntries, hasSample]);
}
