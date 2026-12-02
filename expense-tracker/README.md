# Household Expenses (PWA)

A fast, offline-first tracker for Pubudu & Hiruni's **shared household spending** (everything is split 70:30). Pubudu logs day to day; Hiruni's monthly grocery and food-delivery totals are added in one go from the Settle screen. Built with React + TypeScript + Vite, Tailwind, and IndexedDB (Dexie). You can install it on your phone's home screen, and it works with no signal.

## Screens

| Tab | What it does |
| --- | --- |
| **＋ Add** (opens first) | Keypad for the amount, then the item and category chips. The date defaults to today and the payer to Pubudu. The category is suggested from past entries and keywords (PickMe → Rides, Cargills → Groceries, fuel → Fuel). Date and payer stay set between entries, which helps when copying from the notebook. Optional: note, one-off, paid from wedding fund. |
| **Month** | Budget vs spent per category (amber from 80%, red when over), totals, each person's share, planned savings, and the month's entries (tap one to edit or delete). |
| **Trends** | 6-month bar chart with one-offs stacked separately, categories more than 20% above their 3-month average, a list of one-off spikes, and a small chart per category. |
| **Settle** | Add Hiruni's monthly totals (groceries + food deliveries). Each person's 70/30 share vs what they actually paid → "Hiruni owes Pubudu Rs X". Record a full or part settlement. |
| **More** | Insights, Car fund, Wedding gift fund, Import/Export CSV, Settings. |

## Rules the app uses

- Only shared household spending is tracked. Every category is split by the setting (default 70:30). Personal spending stays out of the app.
- **Wedding-fund purchases** come out of the gift fund's balance. They don't count against the monthly budget, settle-up, or trends.
- **One-off** expenses still count in the budget and settle-up, but they're left out of the "normal month" trend lines and the >20% flags.
- **Car fund:** Rs 25,000 accrues every month from the start month. Every expense in *Car maintenance & repairs* draws it down.
- **Planned savings** = income (USD × rate) − your 70/30 share of spending, with actual car repairs replaced by the steady Rs 25,000 set-aside (the fund absorbs the lumpy repairs).

## Data model

```
Expense     id, date (YYYY-MM-DD), item, categoryId, amount (LKR int), paidBy (p1|p2),
            note?, oneOff?, fromWeddingFund?, createdAt
Category    id, name, kind (always 'shared' for now), budget, order
Settlement  id, date, month (YYYY-MM), from, to, amount, note?
FundEntry   id, fund ('wedding'), date, amount (+deposit / −withdrawal), note
Settings    payer names, incomes (USD), exchange rate, split %, car fund {category, monthly,
            start month, opening}, wedding fund {opening}
```

Every synced row also has `updatedAt`, `deleted` (soft delete) and `dirty`. Ids are UUIDs created on the phone.

## Using it on two phones

To let Pubudu and Hiruni both enter expenses and see each other's, set up the free Supabase sync. The steps are in [SUPABASE.md](SUPABASE.md).

Code map:

- `src/lib/calc.ts`: all the money logic as pure functions (split, settle-up, budgets, car fund, wedding ledger, trends). Tested in `calc.test.ts`.
- `src/lib/insights.ts`: plain-English insights.
- `src/lib/csv.ts`, `src/lib/suggest.ts`: CSV import/export and category suggestions.
- `src/data/`: Dexie database, write API (`repo.ts`), live read hook, history import, and two-phone sync (`sync.ts`, `cloud.ts`, SQL in `supabase/setup.sql`).
- `src/screens/`: one file per screen.

## Run locally

Requires Node 20+.

```bash
cd expense-tracker
npm install
npm run dev        # http://localhost:5173 (also printed: a LAN URL to open on your phone)
npm test           # unit tests
npm run build      # production build in dist/
npm run preview    # serve the production build (service worker active)
```

### Notebook history

Any CSV in `src/data/history/` is imported automatically the first time the app opens on a phone (rows already there are skipped). Without one, the app starts empty and you can import the CSV from **More → Import / export** instead.

## Deploy free on Vercel

1. Push this repo to GitHub (it already is).
2. Go to [vercel.com](https://vercel.com) → sign in with GitHub → **Add New… → Project** → import `pubudu20/pubudu20`.
3. Set **Root Directory** to `expense-tracker`. Vercel detects Vite automatically (build `npm run build`, output `dist`).
4. Click **Deploy**. You get a URL like `https://household-expenses.vercel.app`. Every push to `main` redeploys.

Netlify and Cloudflare Pages work the same way: base directory `expense-tracker`, build `npm run build`, publish `dist`.

## Install on your phones

- **Android (Chrome):** open the URL → menu ⋮ → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open the URL → Share → **Add to Home Screen**.

After the first load it works fully offline. Updates install themselves the next time you open it online.

> Without sync, data lives only on each phone (IndexedDB). Keep a backup with **More → Import/Export → Export everything**, or set up sync (see [SUPABASE.md](SUPABASE.md)).

## CSV format

`Date, Item, Category, Amount (Rs), Paid by`, which matches the existing spreadsheet. Dates are DD/MM/YYYY. Amounts can be `12500`, `12,500` or `Rs 12,500`. Exports add `Note, One-off, Wedding fund` columns at the end, and imports accept files with or without them. Unknown category names go to Miscellaneous, and the import preview tells you which ones.
