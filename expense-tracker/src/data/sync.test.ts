import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseDB } from './db';
import { DEFAULT_CATEGORIES, defaultSettings } from './defaults';
import { syncOnce, type RemoteAdapter, type RemoteRecord } from './sync';
import type { Expense } from './types';

/** In-memory server with the same rules as supabase/setup.sql: newest updated_at wins, every accepted write gets a new seq. */
class FakeServer implements RemoteAdapter {
  rows = new Map<string, RemoteRecord>();
  seq = 0;
  async push(rows: Omit<RemoteRecord, 'seq'>[]) {
    for (const r of rows) {
      const key = `${r.tbl}|${r.id}`;
      const old = this.rows.get(key);
      if (old && r.updated_at < old.updated_at) continue;
      this.rows.set(key, { ...structuredClone(r), seq: ++this.seq });
    }
  }
  async pull(since: number, limit: number) {
    return [...this.rows.values()]
      .filter((r) => r.seq > since)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, limit)
      .map((r) => structuredClone(r));
  }
}

let clock = 1_000;
let n = 0;
beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => ++clock);
});
afterEach(() => vi.restoreAllMocks());

async function phone(name: string) {
  const db = new ExpenseDB(`${name}-${++n}`);
  await db.settings.put({ ...defaultSettings(), updatedAt: Date.now() });
  await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
  return db;
}

const expense = (id: string, item: string, amount: number, paidBy: 'p1' | 'p2' = 'p1'): Expense => ({
  id, date: '2026-12-01', item, categoryId: 'groceries', amount, paidBy, createdAt: 1, updatedAt: 0, deleted: 0, dirty: 1,
});
const live = async (db: ExpenseDB) => (await db.expenses.toArray()).filter((e) => !e.deleted).map((e) => `${e.item}:${e.amount}`).sort();

describe('two-phone sync', () => {
  it('first phone uploads everything; second phone joins without clobbering the household setup', async () => {
    const server = new FakeServer();
    const pubudu = await phone('pubudu');
    await pubudu.categories.update('dining', { budget: 45000 }); // a budget he changed
    await pubudu.settings.update('app', { exchangeRate: 300, updatedAt: Date.now(), dirty: 1 });
    await pubudu.expenses.add(expense('e1', 'Cargills', 4395));

    const r1 = await syncOnce(pubudu, server);
    expect(r1.first).toBe(true);
    expect(r1.pushed).toBeGreaterThan(20); // settings + 20 categories + 1 expense
    expect(await pubudu.expenses.where('dirty').equals(1).count()).toBe(0);

    // Hiruni's phone is set up later: fresh defaults (newer timestamps!) and one entry of her own.
    const hiruni = await phone('hiruni');
    await hiruni.expenses.add(expense('e2', 'Keells', 6320, 'p2'));
    const r2 = await syncOnce(hiruni, server);
    expect(r2.first).toBe(true);
    expect((await hiruni.categories.get('dining'))!.budget).toBe(45000); // household's budget, not her default
    expect((await hiruni.settings.get('app'))!.exchangeRate).toBe(300);
    expect(await live(hiruni)).toEqual(['Cargills:4395', 'Keells:6320']);

    await syncOnce(pubudu, server);
    expect(await live(pubudu)).toEqual(['Cargills:4395', 'Keells:6320']);
    expect((await pubudu.categories.get('dining'))!.budget).toBe(45000);
  });

  it('the later edit wins when both phones change the same entry', async () => {
    const server = new FakeServer();
    const a = await phone('a');
    await a.expenses.add(expense('x', 'Dinner', 5000));
    await syncOnce(a, server);
    const b = await phone('b');
    await syncOnce(b, server);

    await a.expenses.update('x', { amount: 5500 }); // earlier edit
    await b.expenses.update('x', { amount: 6000 }); // later edit
    await syncOnce(b, server);
    await syncOnce(a, server); // a's older edit must not overwrite b's newer one
    await syncOnce(b, server);
    expect(await live(a)).toEqual(['Dinner:6000']);
    expect(await live(b)).toEqual(['Dinner:6000']);
  });

  it('deletes reach the other phone', async () => {
    const server = new FakeServer();
    const a = await phone('a');
    await a.expenses.add(expense('d', 'Mistake', 999));
    await syncOnce(a, server);
    const b = await phone('b');
    await syncOnce(b, server);
    expect(await live(b)).toEqual(['Mistake:999']);

    await b.expenses.update('d', { deleted: 1 });
    await syncOnce(b, server);
    await syncOnce(a, server);
    expect(await live(a)).toEqual([]);
  });

  it('keeps an offline edit that is newer than what the server has', async () => {
    const server = new FakeServer();
    const a = await phone('a');
    await a.expenses.add(expense('o', 'Fuel', 10000));
    await syncOnce(a, server);
    const b = await phone('b');
    await syncOnce(b, server);

    await b.expenses.update('o', { amount: 11000 }); // b edits first and syncs
    await syncOnce(b, server);
    await a.expenses.update('o', { amount: 12000 }); // a edits later while offline
    await syncOnce(a, server); // a pulls b's older edit but keeps its own newer one, then pushes
    await syncOnce(b, server);
    expect(await live(a)).toEqual(['Fuel:12000']);
    expect(await live(b)).toEqual(['Fuel:12000']);
  });

  it('pulled rows are not uploaded again and a quiet sync does nothing', async () => {
    const server = new FakeServer();
    const a = await phone('a');
    await a.expenses.add(expense('q', 'Rent', 70000));
    await syncOnce(a, server);
    const b = await phone('b');
    await syncOnce(b, server);
    const seqBefore = server.seq;
    const again = await syncOnce(b, server);
    expect(again).toEqual({ pushed: 0, pulled: 0, first: false });
    expect(server.seq).toBe(seqBefore);
  });
});
