-- Household Expenses: sync storage.
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Safe to run more than once.
--
-- One table holds every synced row (expenses, categories, settlements, fund entries, settings)
-- as JSON. Each signed-in account only ever sees its own rows (row-level security), and both
-- phones sign in with the same household account.

create sequence if not exists public.records_seq;

create table if not exists public.records (
  user_id    uuid     not null default auth.uid() references auth.users on delete cascade,
  tbl        text     not null,
  id         text     not null,
  data       jsonb    not null,
  updated_at bigint   not null,          -- when the row was last edited on a phone (ms)
  deleted    smallint not null default 0,
  seq        bigint   not null default nextval('public.records_seq'), -- server change counter
  primary key (user_id, tbl, id)
);

create index if not exists records_user_seq on public.records (user_id, seq);

alter table public.records enable row level security;

drop policy if exists "own household rows" on public.records;
create policy "own household rows" on public.records
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Last edit wins: an older edit arriving late never overwrites a newer one.
-- Every accepted change gets a new seq, which is how phones ask "what changed since I last looked?".
create or replace function public.records_bump() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return old;
  end if;
  new.seq := nextval('public.records_seq');
  return new;
end $$;

drop trigger if exists records_bump on public.records;
create trigger records_bump
  before insert or update on public.records
  for each row execute function public.records_bump();

-- Instant updates: tell the other phone as soon as something changes.
do $$
begin
  alter publication supabase_realtime add table public.records;
exception
  when duplicate_object then null;  -- already added
  when undefined_object then null;  -- realtime not available; the app still syncs every minute
end $$;
