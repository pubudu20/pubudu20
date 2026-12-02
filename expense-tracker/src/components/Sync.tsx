import { useState, useSyncExternalStore } from 'react';
import { useApp } from '../context';
import { signIn, signOut, syncConfigured, syncNow, syncStore, type SyncStatus } from '../data/cloud';
import type { PayerId } from '../data/types';
import { getMyPayer, setMyPayer } from '../lib/device';

export const useSyncStatus = () => useSyncExternalStore(syncStore.subscribe, syncStore.get);

function ago(ms?: number): string {
  if (!ms) return '';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

const label = (st: SyncStatus): { text: string; dot: string } => {
  switch (st.state) {
    case 'ok':
      return { text: `Synced ${ago(st.lastSync)}`, dot: 'bg-teal-500' };
    case 'syncing':
      return { text: 'Syncing…', dot: 'bg-sky-500 animate-pulse' };
    case 'offline':
      return { text: 'Offline – will sync later', dot: 'bg-slate-400' };
    case 'error':
      return { text: 'Sync problem', dot: 'bg-red-500' };
    case 'signed-out':
      return { text: 'Not signed in', dot: 'bg-amber-500' };
    default:
      return { text: 'This phone only', dot: 'bg-slate-400' };
  }
};

/** Small status pill for page headers. Hidden when sync isn't set up. */
export function SyncBadge() {
  const st = useSyncStatus();
  const { navigate } = useApp();
  if (st.state === 'off') return null;
  const { text, dot } = label(st);
  return (
    <button className="flex min-h-10 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800" onClick={() => navigate('settings')}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {text}
    </button>
  );
}

/** Settings section: sign in, status, and which person this phone belongs to. */
export function SyncSettings() {
  const st = useSyncStatus();
  const { payer, toast } = useApp();
  const [me, setMe] = useState<PayerId>(getMyPayer);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { text, dot } = label(st);

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Sync between phones</h2>

      <div>
        <span className="label">This phone belongs to</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="This phone belongs to">
          {(['p1', 'p2'] as const).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={me === p}
              className={me === p ? 'btn-primary' : 'btn-ghost'}
              onClick={() => {
                setMyPayer(p);
                setMe(p);
                toast(`New expenses on this phone default to "paid by ${payer(p)}"`);
              }}
            >
              {payer(p)}
            </button>
          ))}
        </div>
      </div>

      {st.state === 'off' ? (
        <p className="text-sm muted">
          Sync isn't set up yet, so this phone keeps its own data. To share entries between both phones, follow the steps in
          SUPABASE.md (a free Supabase project + two settings in Vercel).
        </p>
      ) : st.state === 'signed-out' ? (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr('');
            try {
              await signIn(email, password);
              setPassword('');
              toast('Signed in – syncing…');
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="text-sm muted">Sign in with your household account (the same one on both phones).</p>
          <input className="input" type="email" autoComplete="username" placeholder="Household email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="input" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {err && <p className="text-sm text-red-600 dark:text-red-400">{err}</p>}
          <button className="btn-primary w-full" disabled={busy || !email || !password}>
            {busy ? 'Signing in…' : 'Sign in & sync'}
          </button>
        </form>
      ) : (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden />
            <span>
              <strong>{text}</strong>
              {st.email && <span className="muted"> · {st.email}</span>}
            </span>
          </p>
          {st.state === 'error' && st.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{st.error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => void syncNow()} disabled={st.state === 'syncing'}>
              Sync now
            </button>
            <button
              className="btn-ghost"
              onClick={async () => {
                if (!confirm('Stop syncing on this phone? Its entries stay here; signing in again merges them back.')) return;
                await signOut();
                toast('Signed out');
              }}
            >
              Sign out
            </button>
          </div>
          <p className="text-xs muted">Changes from either phone show up on the other within a few seconds when both are online, and catch up automatically after being offline.</p>
        </div>
      )}
    </section>
  );
}

export { syncConfigured };
