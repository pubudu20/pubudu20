import { db } from './db';
import { DEFAULT_CATEGORIES, defaultSettings } from './defaults';
import { buildSampleData, SAMPLE_WEDDING_OPENING } from './seed';
import type { Category, Expense, FundEntry, Settings, Settlement } from './types';
import { currentMonth, uid } from '../lib/format';
import { dedupeKey, type ImportRow } from '../lib/csv';

/**
 * All writes go through this module. Screens never touch Dexie directly for
 * writes, so the sync engine only has to understand these few shapes.
 */

type NewExpense = Omit<Expense, 'id' | 'updatedAt' | 'deleted' | 'dirty' | 'createdAt'>;

export async function initDb(): Promise<void> {
  await db.transaction('rw', [db.settings, db.categories, db.expenses, db.settlements, db.fundEntries, db.meta], async () => {
    if (!(await db.settings.get('app'))) await db.settings.put(defaultSettings(currentMonth()));
    if ((await db.categories.count()) === 0) await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
    const seeded = await db.meta.get('seeded');
    let skipSample = false;
    try {
      skipSample = localStorage.getItem('skipSample') === '1';
    } catch {
      /* ignore */
    }
    if (!seeded && skipSample) await db.meta.put({ key: 'seeded', value: true });
    else if (!seeded) {
      const { expenses, settlements, fundEntries, weddingOpening, carStart } = buildSampleData();
      await db.expenses.bulkAdd(expenses);
      await db.settlements.bulkAdd(settlements);
      await db.fundEntries.bulkAdd(fundEntries);
      const s = (await db.settings.get('app'))!;
      await db.settings.put({
        ...s,
        weddingFund: { opening: weddingOpening },
        carFund: { ...s.carFund, startMonth: carStart },
        updatedAt: Date.now(),
        dirty: 1,
      });
      await db.meta.put({ key: 'seeded', value: true });
      await db.meta.put({ key: 'hasSample', value: true });
      await db.meta.put({ key: 'sampleCarStart', value: carStart });
    }
  });
}

/* Expenses -------------------------------------------------------------- */

export async function addExpense(e: NewExpense): Promise<string> {
  const id = uid();
  await db.expenses.add({ ...e, id, createdAt: Date.now(), updatedAt: 0, deleted: 0, dirty: 1 });
  return id;
}

export async function updateExpense(id: string, changes: Partial<NewExpense>): Promise<void> {
  await db.expenses.update(id, changes);
}

export async function deleteExpense(id: string): Promise<void> {
  await db.expenses.update(id, { deleted: 1 });
}

export async function restoreExpense(id: string): Promise<void> {
  await db.expenses.update(id, { deleted: 0 });
}

export async function importExpenses(rows: ImportRow[]): Promise<{ added: number; skipped: number }> {
  return db.transaction('rw', db.expenses, async () => {
    const existing = new Set((await db.expenses.filter((e) => !e.deleted).toArray()).map(dedupeKey));
    const now = Date.now();
    const fresh = rows.filter((r) => {
      const k = dedupeKey(r);
      if (existing.has(k)) return false;
      existing.add(k);
      return true;
    });
    await db.expenses.bulkAdd(
      fresh.map((r, i) => ({ ...r, id: uid(), createdAt: now + i, updatedAt: 0, deleted: 0 as const, dirty: 1 as const })),
    );
    return { added: fresh.length, skipped: rows.length - fresh.length };
  });
}

/* Settlements & funds ---------------------------------------------------- */

export async function addSettlement(s: Omit<Settlement, 'id' | 'updatedAt' | 'deleted' | 'dirty'>): Promise<void> {
  await db.settlements.add({ ...s, id: uid(), updatedAt: 0, deleted: 0, dirty: 1 });
}

export async function deleteSettlement(id: string): Promise<void> {
  await db.settlements.update(id, { deleted: 1 });
}

export async function addFundEntry(f: Omit<FundEntry, 'id' | 'updatedAt' | 'deleted' | 'dirty'>): Promise<void> {
  await db.fundEntries.add({ ...f, id: uid(), updatedAt: 0, deleted: 0, dirty: 1 });
}

export async function deleteFundEntry(id: string): Promise<void> {
  await db.fundEntries.update(id, { deleted: 1 });
}

/* Settings & categories -------------------------------------------------- */

export async function saveSettings(changes: Partial<Settings>): Promise<void> {
  const s = (await db.settings.get('app'))!;
  await db.settings.put({ ...s, ...changes, id: 'app', updatedAt: Date.now(), dirty: 1 });
}

export async function saveCategory(c: Category): Promise<void> {
  await db.categories.put({ ...c, updatedAt: Date.now(), dirty: 1 });
}

export async function addCategory(c: Pick<Category, 'name' | 'kind' | 'budget'>): Promise<void> {
  const max = (await db.categories.orderBy('order').last())?.order ?? 0;
  await db.categories.add({ ...c, id: uid(), order: max + 1, updatedAt: 0, deleted: 0, dirty: 1 });
}

/** Soft-delete. Old expenses keep their categoryId and show as "(deleted) Name". */
export async function deleteCategory(id: string): Promise<void> {
  await db.categories.update(id, { deleted: 1 });
}

export async function moveCategory(id: string, dir: -1 | 1): Promise<void> {
  const list = (await db.categories.orderBy('order').toArray()).filter((c) => !c.deleted);
  const i = list.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  await db.transaction('rw', db.categories, async () => {
    await db.categories.update(list[i].id, { order: list[j].order });
    await db.categories.update(list[j].id, { order: list[i].order });
  });
}

/* Sample data ----------------------------------------------------------- */

export async function clearSampleData(): Promise<number> {
  return db.transaction('rw', [db.expenses, db.settlements, db.fundEntries, db.meta, db.settings], async () => {
    const ids = (await db.expenses.filter((e) => !!e.sample).primaryKeys()) as string[];
    // Hard delete: sample rows were never meant to sync anywhere.
    await db.expenses.bulkDelete(ids);
    await db.settlements.bulkDelete((await db.settlements.filter((s) => !!s.sample).primaryKeys()) as string[]);
    await db.fundEntries.bulkDelete((await db.fundEntries.filter((f) => !!f.sample).primaryKeys()) as string[]);
    await db.meta.put({ key: 'hasSample', value: false });
    // Undo the sample tweaks to settings, unless you've already changed them yourself.
    const s = (await db.settings.get('app'))!;
    const sampleCarStart = (await db.meta.get('sampleCarStart'))?.value;
    await db.settings.put({
      ...s,
      weddingFund: s.weddingFund.opening === SAMPLE_WEDDING_OPENING ? { opening: 0 } : s.weddingFund,
      carFund: s.carFund.startMonth === sampleCarStart ? { ...s.carFund, startMonth: currentMonth() } : s.carFund,
      updatedAt: Date.now(),
      dirty: 1,
    });
    return ids.length;
  });
}

export async function eraseEverything(): Promise<void> {
  try {
    localStorage.setItem('skipSample', '1'); // don't bring the demo data back
  } catch {
    /* ignore */
  }
  await db.delete();
  location.reload();
}
