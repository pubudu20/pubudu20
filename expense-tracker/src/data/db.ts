import Dexie, { type EntityTable } from 'dexie';
import type { Category, Expense, FundEntry, Settings, Settlement } from './types';

/**
 * Local-first storage. The UI only ever reads/writes this IndexedDB database;
 * a future sync engine (see ./sync.ts) pushes rows with `dirty = 1` to Supabase
 * and pulls remote changes back in. That way the app stays instant and fully
 * offline, and adding sync doesn't touch any screen.
 */
/**
 * `applyingRemote` is set while the sync engine writes server rows, so they aren't re-marked dirty.
 * `onLocalChange` is called after the user changes something, so the sync engine can upload it soon.
 */
export const syncFlags: { applyingRemote: boolean; onLocalChange: (() => void) | null } = { applyingRemote: false, onLocalChange: null };

export function notifyLocalChange(): void {
  if (syncFlags.onLocalChange) setTimeout(syncFlags.onLocalChange, 0);
}

export class ExpenseDB extends Dexie {
  expenses!: EntityTable<Expense, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  settlements!: EntityTable<Settlement, 'id'>;
  fundEntries!: EntityTable<FundEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>;

  constructor(name = 'household-expenses') {
    super(name);
    this.version(1).stores({
      expenses: 'id, date, categoryId, paidBy, updatedAt, dirty, deleted, sample',
      categories: 'id, order, updatedAt, dirty',
      settlements: 'id, month, updatedAt, dirty, deleted',
      fundEntries: 'id, fund, date, updatedAt, dirty, deleted',
      settings: 'id',
      meta: 'key',
    });

    // Stamp every write so the sync engine knows what changed and when.
    for (const table of [this.expenses, this.categories, this.settlements, this.fundEntries] as const) {
      (table as Dexie.Table).hook('creating', (_pk, obj) => {
        if (syncFlags.applyingRemote) return;
        obj.updatedAt = Date.now();
        obj.dirty = 1;
        obj.deleted ??= 0;
        notifyLocalChange();
      });
      (table as Dexie.Table).hook('updating', (mods) => {
        // Sync bookkeeping (pulls, or clearing the dirty flag after a push) is left untouched.
        if (syncFlags.applyingRemote || (mods as { dirty?: number }).dirty === 0) return undefined;
        notifyLocalChange();
        return { updatedAt: Date.now(), dirty: 1 };
      });
    }
  }
}

export const db = new ExpenseDB();
