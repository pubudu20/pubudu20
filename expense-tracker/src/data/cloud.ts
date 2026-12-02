/**
 * Supabase connection: sign-in, the background sync loop and a small status store for the UI.
 *
 * Sync is switched on by two build-time settings (Vercel → Settings → Environment Variables):
 *   VITE_SUPABASE_URL       e.g. https://abcd1234.supabase.co
 *   VITE_SUPABASE_ANON_KEY  the project's "anon" / publishable key (safe to ship; row-level security protects the data)
 * Without them the app works exactly as before, on one phone.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { db, syncFlags } from './db';
import { resetSyncState, syncOnce, type RemoteAdapter, type RemoteRecord } from './sync';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const syncConfigured = !!(URL && KEY);

export type SyncState = 'off' | 'signed-out' | 'syncing' | 'ok' | 'offline' | 'error';
export interface SyncStatus {
  state: SyncState;
  email?: string;
  lastSync?: number;
  error?: string;
}

let status: SyncStatus = { state: syncConfigured ? 'signed-out' : 'off' };
const listeners = new Set<() => void>();
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}
/** For useSyncExternalStore. */
export const syncStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  get: () => status,
};

let client: SupabaseClient | null = null;
async function getClient(): Promise<SupabaseClient> {
  if (!client) {
    // Loaded only when sync is configured, so the one-phone app stays small.
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  return client;
}

function adapter(c: SupabaseClient, userId: string): RemoteAdapter {
  return {
    async push(rows) {
      const { error } = await c.from('records').upsert(
        rows.map((r) => ({ ...r, user_id: userId })),
        { onConflict: 'user_id,tbl,id' },
      );
      if (error) throw new Error(error.message);
    },
    async pull(since, limit) {
      const { data, error } = await c
        .from('records')
        .select('tbl,id,data,updated_at,deleted,seq')
        .gt('seq', since)
        .order('seq')
        .limit(limit);
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({ ...r, seq: Number(r.seq), updated_at: Number(r.updated_at) })) as RemoteRecord[];
    },
  };
}

let running = false;
let again = false;
let timer: number | undefined;

export async function syncNow(): Promise<void> {
  if (!syncConfigured) return;
  if (running) {
    again = true;
    return;
  }
  const c = await getClient();
  const { data } = await c.auth.getSession();
  const session = data.session;
  if (!session) return setStatus({ state: 'signed-out', email: undefined });
  if (!navigator.onLine) return setStatus({ state: 'offline', email: session.user.email });
  running = true;
  setStatus({ state: 'syncing', email: session.user.email });
  try {
    await syncOnce(db, adapter(c, session.user.id));
    setStatus({ state: 'ok', lastSync: Date.now(), error: undefined });
  } catch (e) {
    setStatus({ state: navigator.onLine ? 'error' : 'offline', error: e instanceof Error ? e.message : String(e) });
  } finally {
    running = false;
    if (again) {
      again = false;
      requestSync();
    }
  }
}

/** Sync soon (debounced), e.g. right after the user saves something. */
export function requestSync(delay = 1500): void {
  if (!syncConfigured) return;
  clearTimeout(timer);
  timer = window.setTimeout(syncNow, delay);
}

let channel: ReturnType<SupabaseClient['channel']> | null = null;
function listenForChanges(c: SupabaseClient) {
  if (channel) return;
  // Instant updates when the other phone saves something (falls back to the 1-minute timer).
  channel = c
    .channel('records')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, () => requestSync(500))
    .subscribe();
}

export async function startSync(): Promise<void> {
  if (!syncConfigured) return;
  syncFlags.onLocalChange = () => requestSync();
  const c = await getClient();
  c.auth.onAuthStateChange((_event, session) => {
    if (session) {
      setStatus({ email: session.user.email ?? undefined });
      listenForChanges(c);
      requestSync(0);
    } else {
      setStatus({ state: 'signed-out', email: undefined });
    }
  });
  window.setInterval(() => document.visibilityState === 'visible' && requestSync(0), 60_000);
  addEventListener('online', () => requestSync(0));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && requestSync(0));
}

export async function signIn(email: string, password: string): Promise<void> {
  const c = await getClient();
  const { error } = await c.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message);
}

/** Stop syncing on this phone. Its data stays; signing in again merges with the household. */
export async function signOut(): Promise<void> {
  const c = await getClient();
  await channel?.unsubscribe();
  channel = null;
  await c.auth.signOut();
  await resetSyncState(db);
  setStatus({ state: 'signed-out', email: undefined, lastSync: undefined, error: undefined });
}
