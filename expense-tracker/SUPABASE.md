# Sync between two phones (Supabase)

Without these steps the app works on one phone. With them, Pubudu and Hiruni both enter expenses on their own phones and see each other's entries within seconds. It still works offline and catches up when back online.

It uses a free [Supabase](https://supabase.com) project and **one shared household login** that both phones sign in with.

## One-time setup (about 10 minutes, on a computer is easiest)

1. **Create the project**
   - Sign up at https://supabase.com (free plan) → **New project**.
   - Name: `household-expenses`. Set a database password (save it somewhere; the app doesn't need it). Region: **Mumbai** (closest to Sri Lanka).
   - Wait about 2 minutes for it to finish setting up.

2. **Create the table:** in the project, open **SQL Editor → New query**. Paste the whole of [`supabase/setup.sql`](supabase/setup.sql) and click **Run**. It should say "Success. No rows returned".

3. **Create the household login:** go to **Authentication → Users → Add user → Create new user**.
   - Email: any email you both can use (e.g. yours).
   - Password: something you'll both type on your phones.
   - Tick **Auto Confirm User** → **Create user**.

4. **Copy the two connection values:** go to **Project Settings → API** (or **Connect**). Copy:
   - **Project URL**, e.g. `https://abcd1234.supabase.co`
   - **anon public** key (also called the publishable key). It is meant to be public: the database only lets the signed-in household read or write its data.

5. **Give them to the app on Vercel:** Vercel → your project → **Settings → Environment Variables**. Add:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon key

   Then **Deployments** → the latest one → **⋯ → Redeploy**.

## On each phone

1. Open the app and close/reopen it once so it loads the new version.
2. **More → Settings → Sync between phones**:
   - **This phone belongs to:** Pubudu on yours, Hiruni on hers. This sets the default "Paid by" for new entries.
   - Sign in with the household email and password.
3. **Do Pubudu's phone first** (it has the notebook history), then Hiruni's. Her phone downloads everything.

> Hiruni's phone should start empty. Don't import the notebook CSV there too, or entries will be doubled. If it already has data, use **Settings → Erase everything** on her phone before signing in.

From then on:
- Entries, edits, deletes, categories, budgets, funds and settings all sync. If both phones change the same thing, the later change wins.
- The badge at the top of the Month screen shows "Synced just now", "Offline – will sync later", and so on. Tap it for the sync settings.
- Once Hiruni logs her own spending, you no longer need the "Hiruni's spending" monthly-total box on the Settle screen, unless she prefers to send totals.

## How it works

- `supabase/setup.sql` creates one table, `records`, holding every synced row as JSON. Row-level security means each login only ever sees its own rows. A trigger keeps the newest edit and gives every change an increasing `seq` number.
- The app (`src/data/sync.ts`, `src/data/cloud.ts`) uploads rows changed on the phone, then downloads anything with a newer `seq`. This happens after every save, when the other phone saves (Supabase Realtime), when the app is opened, and every minute.
- The free Supabase plan pauses a project after a week with no activity. Opening the app regularly keeps it awake, and a paused project can be resumed from the Supabase dashboard.
