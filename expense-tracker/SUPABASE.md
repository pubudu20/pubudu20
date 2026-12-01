# Adding Supabase sync (later)

The app is **local-first**: each phone keeps its own IndexedDB copy, and the screens only ever read from it. Sync is a background loop, already sketched in `src/data/sync.ts`:

1. **Push**: send every row with `dirty = 1` to Supabase (upsert), then clear `dirty`.
2. **Pull**: fetch rows with `updated_at > last pull` and write them locally. The newest `updatedAt` wins.
3. Deletes are soft (`deleted = 1`), so they reach the other phone.

## Tables

```sql
create table households (id uuid primary key default gen_random_uuid(), name text);
create table household_members (
  household_id uuid references households on delete cascade,
  user_id uuid references auth.users on delete cascade,
  payer text check (payer in ('p1','p2')),
  primary key (household_id, user_id)
);

-- One table per synced Dexie table; columns mirror src/data/types.ts.
create table expenses (
  id uuid primary key,
  household_id uuid not null references households,
  date date not null, item text not null, category_id text not null,
  amount integer not null, paid_by text not null,
  note text, one_off boolean, from_wedding_fund boolean,
  created_at bigint, updated_at bigint not null, deleted smallint not null default 0
);
create table categories  (id text primary key, household_id uuid not null references households, name text, kind text, budget integer, "order" integer, updated_at bigint not null, deleted smallint not null default 0);
create table settlements (id uuid primary key, household_id uuid not null references households, date date, month text, "from" text, "to" text, amount integer, note text, updated_at bigint not null, deleted smallint not null default 0);
create table fund_entries(id uuid primary key, household_id uuid not null references households, fund text, date date, amount integer, note text, updated_at bigint not null, deleted smallint not null default 0);
create index on expenses (household_id, updated_at);

-- Row-level security: members see only their household.
alter table expenses enable row level security;
create policy "household members" on expenses using (
  household_id in (select household_id from household_members where user_id = auth.uid())
);
-- (repeat enable + policy for categories, settlements, fund_entries)
```

> Built-in category ids (`rent`, `groceries`, …) are the same on both phones, so they merge cleanly. If you sync categories, use `(household_id, id)` as the key.

## Steps

1. `npm i @supabase/supabase-js`
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (locally in `.env.local`; on Vercel under Settings → Environment Variables).
3. Add a sign-in screen (email magic link) and map the signed-in user to `p1`/`p2` via `household_members`.
4. Implement `RemoteAdapter` (camelCase ↔ snake_case, add `household_id`), then call `syncOnce()` on startup, on `online`/`visibilitychange`, and every ~60 s.
5. Sync `settings` too (one row per household) if you want the rate, split and budgets shared.
