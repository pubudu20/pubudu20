/**
 * Two-phone sync (local-first).
 *
 * Each phone keeps its own IndexedDB copy, and the screens only ever read from it.
 * A sync pass:
 *   1. pushes rows this phone changed (`dirty = 1`) to the server;
 *   2. pulls rows the server got since this phone last looked (by the server's `seq`).
 * The newest edit (`updatedAt`) wins on both sides. Deletes are soft (`deleted = 1`) so
 * they reach the other phone.
 *
 * The very first pass on a phone pulls before pushing and lets the household's data win.
 * That way a newly set-up phone's default categories/settings don't overwrite the ones
 * already in use. Its own expenses still upload, because they have their own ids.
 */
import type { ExpenseDB } from './db';
import { syncFlags } from './db';

export type SyncTable = 'expenses' | 'categories' | 'settlements' | 'fundEntries' | 'settings';
export const SYNC_TABLES: SyncTable[] = ['settings', 'categories', 'expenses', 'settlements', 'fundEntries'];

export interface RemoteRecord {
  tbl: SyncTable;
  id: string;
  data: Record<string, unknown>;
  updated_at: number;
  deleted: 0 | 1;
  seq: number;
}

export interface RemoteAdapter {
  /** Upsert rows; the server keeps whichever version has the newest updated_at. */
  push(rows: Omit<RemoteRecord, 'seq'>[]): Promise<void>;
  /** Rows the server accepted after `sinceSeq`, oldest first. */
  pull(sinceSeq: number, limit: number): Promise<RemoteRecord[]>;
}

const LAST_SEQ = 'sync:lastSeq';
const PAGE = 1000;

type Row = { id: string; updatedAt: number; dirty?: number; deleted?: number; sample?: boolean } & Record<string, unknown>;

export interface SyncResult {
  pushed: number;
  pulled: number;
  first: boolean;
}

export async function syncOnce(db: ExpenseDB, remote: RemoteAdapter): Promise<SyncResult> {
  const first = (await db.meta.get(LAST_SEQ)) === undefined;
  let pulled = 0;
  if (first) pulled += await pullAll(db, remote, true);
  const pushed = await pushDirty(db, remote);
  pulled += await pullAll(db, remote, false);
  return { pushed, pulled, first };
}

/** Forget sync progress (e.g. on sign-out), so the next sign-in starts as a first sync. */
export async function resetSyncState(db: ExpenseDB): Promise<void> {
  await db.meta.delete(LAST_SEQ);
}

async function dirtyRows(db: ExpenseDB, name: SyncTable): Promise<Row[]> {
  const table = db.table<Row, string>(name);
  // `settings` has no dirty index; it's a single row anyway.
  const rows = name === 'settings' ? await table.toArray() : await table.where('dirty').equals(1).toArray();
  return rows.filter((r) => r.dirty === 1 && !r.sample);
}

async function pushDirty(db: ExpenseDB, remote: RemoteAdapter): Promise<number> {
  let pushed = 0;
  for (const name of SYNC_TABLES) {
    const rows = await dirtyRows(db, name);
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      await remote.push(
        chunk.map(({ dirty: _d, sample: _s, ...data }) => ({
          tbl: name,
          id: String(data.id),
          data,
          updated_at: Number(data.updatedAt) || 0,
          deleted: data.deleted ? 1 : 0,
        })),
      );
      // Only clear the flag if the row wasn't edited again while we were uploading.
      const table = db.table<Row, string>(name);
      await db.transaction('rw', table, async () => {
        for (const r of chunk) {
          const now = await table.get(r.id);
          if (now && now.updatedAt === r.updatedAt) await table.update(r.id, { dirty: 0 });
        }
      });
      pushed += chunk.length;
    }
  }
  return pushed;
}

async function pullAll(db: ExpenseDB, remote: RemoteAdapter, remoteWins: boolean): Promise<number> {
  let since = ((await db.meta.get(LAST_SEQ))?.value as number) ?? 0;
  let count = 0;
  for (;;) {
    const batch = await remote.pull(since, PAGE);
    if (!batch.length) break;
    syncFlags.applyingRemote = true;
    try {
      await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
        for (const rec of batch) {
          if (!SYNC_TABLES.includes(rec.tbl)) continue;
          const table = db.table<Row, string>(rec.tbl);
          const local = await table.get(rec.id);
          // Keep a local edit that hasn't been uploaded yet if it's newer than the server's.
          const keepLocal = !remoteWins && local?.dirty === 1 && local.updatedAt > rec.updated_at;
          if (keepLocal) continue;
          await table.put({ ...rec.data, id: rec.id, updatedAt: rec.updated_at, deleted: rec.deleted, dirty: 0 } as Row);
          count++;
        }
      });
    } finally {
      syncFlags.applyingRemote = false;
    }
    since = batch[batch.length - 1].seq;
    await db.meta.put({ key: LAST_SEQ, value: since });
    if (batch.length < PAGE) break;
  }
  // Mark "has synced before" even when the server was empty.
  if ((await db.meta.get(LAST_SEQ)) === undefined) await db.meta.put({ key: LAST_SEQ, value: since });
  return count;
}
