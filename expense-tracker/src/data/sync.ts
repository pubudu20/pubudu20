/**
 * Supabase sync — NOT wired up yet. This is the plan the data layer is built for.
 *
 * Model: local-first. Each phone keeps its own IndexedDB copy; sync is a
 * background "push dirty rows, pull newer rows" loop with last-write-wins on
 * `updatedAt`. Deletes are soft (`deleted = 1`) so they propagate.
 *
 * To enable:
 *   1. `npm i @supabase/supabase-js`
 *   2. Create the tables in SUPABASE.md, enable email (magic link) auth,
 *      and add both of you to one `household`.
 *   3. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Vercel → Settings → Environment Variables).
 *   4. Implement a `RemoteAdapter` with supabase-js and call `syncOnce()` from
 *      main.tsx on startup, on `online`/`visibilitychange`, and every ~60s.
 *
 * Nothing in the screens needs to change: they read from Dexie via useLiveQuery,
 * so rows pulled from the server simply appear.
 */
import { db, syncFlags } from './db';

export type SyncTable = 'expenses' | 'categories' | 'settlements' | 'fundEntries';
export const SYNC_TABLES: SyncTable[] = ['expenses', 'categories', 'settlements', 'fundEntries'];

export interface RemoteAdapter {
  /** Upsert rows (server keeps the row with the newest updatedAt). */
  push(table: SyncTable, rows: object[]): Promise<void>;
  /** Rows changed on the server since `since` (ms). */
  pull(table: SyncTable, since: number): Promise<Array<{ id: string; updatedAt: number }>>;
}

/** One sync pass. Safe to call repeatedly (e.g. on app focus and every 60s while online). */
export async function syncOnce(remote: RemoteAdapter): Promise<void> {
  for (const name of SYNC_TABLES) {
    const table = db.table(name);
    const dirty = await table.where('dirty').equals(1).toArray();
    if (dirty.length) {
      await remote.push(name, dirty.map(({ dirty: _d, sample: _s, ...row }) => row));
      await table.bulkUpdate(dirty.map((r) => ({ key: r.id, changes: { dirty: 0 } })));
    }
    const sinceKey = `lastPull:${name}`;
    const since = ((await db.meta.get(sinceKey))?.value as number) ?? 0;
    const incoming = await remote.pull(name, since);
    if (incoming.length) {
      syncFlags.applyingRemote = true;
      try {
        await db.transaction('rw', table, async () => {
          for (const row of incoming) {
            const local = await table.get(row.id);
            if (!local || (local.dirty === 0 && local.updatedAt <= row.updatedAt) || local.updatedAt < row.updatedAt) {
              await table.put({ ...row, dirty: 0 });
            }
          }
        });
      } finally {
        syncFlags.applyingRemote = false;
      }
      await db.meta.put({ key: sinceKey, value: Math.max(...incoming.map((r) => r.updatedAt)) });
    }
  }
}
