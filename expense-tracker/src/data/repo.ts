import { db, notifyLocalChange } from './db';
import { DEFAULT_CATEGORIES, DEFAULT_FUNDS, RENAMED_FROM, defaultSettings } from './defaults';
import { isFund } from '../lib/calc';
import type { Category, Expense, FundEntry, Settings, Settlement } from './types';
import { currentMonth, uid } from '../lib/format';
import { dedupeKey, importCsv, type ImportRow } from '../lib/csv';

/**
 * All writes go through this module. Screens never touch Dexie directly for
 * writes, so the sync engine only has to understand these few shapes.
 */

type NewExpense = Omit<Expense, 'id' | 'updatedAt' | 'deleted' | 'dirty' | 'createdAt'>;

/**
 * Notebook history bundled with the app (src/data/history/*.csv). It is imported
 * once per phone. If the folder is empty the app simply starts blank.
 */
const HISTORY = import.meta.glob('./history/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Demo data from v1 (removed): rows carried `sample: true`; the wedding fund opening was set to this. */
const OLD_SAMPLE_WEDDING_OPENING = 600000;

function skipSeed(): boolean {
  try {
    return localStorage.getItem('skipSample') === '1'; // set by "Erase everything"
  } catch {
    return false;
  }
}

export async function initDb(): Promise<void> {
  await db.transaction('rw', [db.settings, db.categories, db.expenses, db.settlements, db.fundEntries, db.meta], async () => {
    if (!(await db.settings.get('app'))) await db.settings.put(defaultSettings());
    if ((await db.categories.count()) === 0) await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));

    if (!(await db.meta.get('v2'))?.value) await migrateV2();
    if (!(await db.meta.get('v3'))?.value) await migrateV3();
    if (!(await db.meta.get('v4'))?.value) await migrateV4();
  });
}

/**
 * v4: the single car fund becomes a per-category "fund" setting, and House maintenance,
 * Transport, Clothes and Medical become funds too. All start where the car fund started
 * (when tracking began), so their history counts.
 */
async function migrateV4(): Promise<void> {
  const s = (await db.settings.get('app'))!;
  const legacy = s.carFund;
  const firstLogged = (await db.expenses.filter((e) => !e.deleted).toArray()).map((e) => e.date.slice(0, 7)).sort()[0];
  const start = legacy?.startMonth ?? firstLogged ?? currentMonth();
  const ids = new Set([...DEFAULT_FUNDS, ...(legacy ? [legacy.categoryId] : [])]);
  for (const id of ids) {
    const c = await db.categories.get(id);
    if (!c || c.deleted || c.fund) continue;
    const fromLegacy = legacy?.categoryId === id;
    await db.categories.update(id, {
      fund: { startMonth: start, opening: fromLegacy ? legacy.opening : 0 },
      // the old car fund had its own monthly amount; a fund's set-aside is now its budget
      ...(fromLegacy ? { budget: legacy.monthly } : {}),
    });
  }
  const { carFund: _old, ...rest } = s;
  await db.settings.put({ ...rest, updatedAt: Date.now(), dirty: 1 });
  await db.meta.put({ key: 'v4', value: true });
}

/** v3: categories renamed / split to match the notebook (PickMe, Highway tolls, Gifts to Hiruni …). */
async function migrateV3(): Promise<void> {
  for (const d of DEFAULT_CATEGORIES) {
    const c = await db.categories.get(d.id);
    if (!c) {
      await db.categories.add({ ...d });
      continue;
    }
    const changes: Partial<Category> = { order: d.order };
    if ((RENAMED_FROM[d.id] ?? []).includes(c.name)) changes.name = d.name;
    if (c.deleted && d.id === 'clothes') Object.assign(changes, { deleted: 0, kind: 'shared', budget: d.budget });
    await db.categories.update(d.id, changes);
  }
  // Categories you added yourself go after the built-in ones.
  const builtIn = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
  for (const c of await db.categories.toArray()) if (!builtIn.has(c.id)) await db.categories.update(c.id, { order: 100 + c.order });
  await db.meta.put({ key: 'v3', value: true });
}

/** v2: shared expenses only + the notebook history instead of demo data. */
async function migrateV2(): Promise<void> {
  {
    const settings = (await db.settings.get('app'))!;

    // 1. Remove v1 demo data, if this phone had it.
    if ((await db.meta.get('hasSample'))?.value) {
      await db.expenses.bulkDelete((await db.expenses.filter((e) => !!e.sample).primaryKeys()) as string[]);
      await db.settlements.bulkDelete((await db.settlements.filter((x) => !!x.sample).primaryKeys()) as string[]);
      await db.fundEntries.bulkDelete((await db.fundEntries.filter((f) => !!f.sample).primaryKeys()) as string[]);
      if (settings.weddingFund.opening === OLD_SAMPLE_WEDDING_OPENING) settings.weddingFund = { opening: 0 };
    }

    // 2. Every category is shared (new built-in categories are added in v3).
    for (const c of await db.categories.toArray()) if (c.kind !== 'shared') await db.categories.update(c.id, { kind: 'shared' });

    // 3. Import the notebook history (skipping anything already there).
    if (!skipSeed()) {
      const categories = (await db.categories.toArray()).filter((c) => !c.deleted);
      const rows = Object.values(HISTORY).flatMap((text) => importCsv(text, categories, settings.payerNames, 'misc').rows);
      const existing = new Set((await db.expenses.filter((e) => !e.deleted).toArray()).map(dedupeKey));
      const now = Date.now();
      const fresh = rows.filter((r) => !existing.has(dedupeKey(r)));
      await db.expenses.bulkAdd(fresh.map((r, i) => ({ ...r, id: uid(), createdAt: now + i, updatedAt: 0, deleted: 0 as const, dirty: 1 as const })));
    }

    await db.settings.put({ ...settings, updatedAt: Date.now(), dirty: 1 });
    await db.meta.bulkPut([
      { key: 'v2', value: true },
      { key: 'seeded', value: true },
      { key: 'hasSample', value: false },
    ]);
  }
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

/** Entries already in the app for the months (and payers) a CSV covers — what "replace" would remove. */
export function importOverlap(rows: ImportRow[], expenses: Expense[]): Expense[] {
  const months = new Set(rows.map((r) => r.date.slice(0, 7)));
  const payers = new Set(rows.map((r) => r.paidBy));
  return expenses.filter((e) => !e.deleted && months.has(e.date.slice(0, 7)) && payers.has(e.paidBy));
}

/**
 * Add imported rows. With `replace`, entries already in those months from the same payer(s)
 * are removed first (so re-importing a corrected notebook doesn't double up); otherwise
 * exact duplicates are skipped. Also moves the car-fund start back if the file has
 * earlier car expenses, so they count against the fund.
 */
export async function importExpenses(rows: ImportRow[], opts: { replace?: boolean } = {}): Promise<{ added: number; skipped: number; replaced: number }> {
  const result = await db.transaction('rw', db.expenses, async () => {
    const live = await db.expenses.filter((e) => !e.deleted).toArray();
    let replaced = 0;
    if (opts.replace) {
      const old = importOverlap(rows, live);
      await db.expenses.bulkUpdate(old.map((e) => ({ key: e.id, changes: { deleted: 1 as const } })));
      replaced = old.length;
    }
    const oldIds = new Set(opts.replace ? importOverlap(rows, live).map((e) => e.id) : []);
    const existing = new Set(live.filter((e) => !oldIds.has(e.id)).map(dedupeKey));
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
    return { added: fresh.length, skipped: rows.length - fresh.length, replaced };
  });

  // A fund starts no later than its earliest imported expense, so that spending draws on it.
  for (const c of (await db.categories.toArray()).filter(isFund)) {
    const first = rows.filter((r) => r.categoryId === c.id).map((r) => r.date.slice(0, 7)).sort()[0];
    if (first && first < c.fund!.startMonth) await db.categories.update(c.id, { fund: { ...c.fund!, startMonth: first } });
  }
  return result;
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
  notifyLocalChange();
}

export async function saveCategory(c: Category): Promise<void> {
  await db.categories.put({ ...c, updatedAt: Date.now(), dirty: 1 });
}

export async function addCategory(c: Pick<Category, 'name' | 'kind' | 'budget'>): Promise<string> {
  const max = (await db.categories.orderBy('order').last())?.order ?? 0;
  const id = uid();
  await db.categories.add({ ...c, id, order: max + 1, updatedAt: 0, deleted: 0, dirty: 1 });
  return id;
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

/* Danger zone ---------------------------------------------------------- */

export async function eraseEverything(): Promise<void> {
  try {
    localStorage.setItem('skipSample', '1'); // don't re-import the notebook history
  } catch {
    /* ignore */
  }
  await db.delete();
  location.reload();
}
