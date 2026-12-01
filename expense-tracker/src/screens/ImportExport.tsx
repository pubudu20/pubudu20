import { useState } from 'react';
import { useApp } from '../context';
import { importCsv, toCsv, type ImportResult } from '../lib/csv';
import { fmtDate, monthLabel, monthOf, rs, todayIso } from '../lib/format';
import { addCategory, importExpenses, importOverlap } from '../data/repo';
import { db } from '../data/db';
import { sum } from '../lib/calc';
import { Page } from '../components/ui';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ImportExport() {
  const { expenses, allCategories, categories, settings, month, toast, catName, payer } = useApp();
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const overlap = preview ? importOverlap(preview.rows, expenses) : [];

  const exportRows = (list: typeof expenses, name: string) => {
    if (!list.length) return toast('Nothing to export');
    download(name, toCsv(list, allCategories, settings.payerNames));
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    const r = importCsv(t, categories, settings.payerNames, fallback());
    setText(t);
    setPreview(r);
    setReplace(importOverlap(r.rows, expenses).length > 0);
  };
  const fallback = () => categories.find((c) => c.id === 'misc')?.id ?? categories[categories.length - 1].id;

  const confirmImport = async () => {
    if (!preview) return;
    setBusy(true);
    // Create any categories from the file that the app doesn't have yet, then re-read the file against them.
    for (const name of preview.unknownCategories) await addCategory({ name, kind: 'shared', budget: 0 });
    const fresh = (await db.categories.toArray()).filter((c) => !c.deleted);
    const rows = importCsv(text, fresh, settings.payerNames, fallback()).rows;
    const { added, skipped, replaced } = await importExpenses(rows, { replace });
    setBusy(false);
    setPreview(null);
    toast(`Imported ${added}${replaced ? ` · replaced ${replaced} old` : ''}${skipped ? ` · skipped ${skipped} duplicates` : ''}`);
  };

  const months = preview ? [...new Set(preview.rows.map((r) => monthOf(r.date)))].sort() : [];

  return (
    <Page title="Import / export">
      <div className="card space-y-3">
        <h2 className="font-semibold">Export CSV</h2>
        <p className="text-sm muted">Columns: Date, Item, Category, Amount (Rs), Paid by — plus Note, One-off, Wedding fund at the end.</p>
        <button className="btn-primary w-full" onClick={() => exportRows(expenses.filter((e) => monthOf(e.date) === month), `expenses-${month}.csv`)}>
          Export {monthLabel(month)}
        </button>
        <button className="btn-ghost w-full" onClick={() => exportRows(expenses, `expenses-all-${todayIso()}.csv`)}>
          Export everything ({expenses.length})
        </button>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Import CSV</h2>
        <p className="text-sm muted">
          Same columns as your spreadsheet. Dates as DD/MM/YYYY, amounts like "12,500" or "Rs 12,500". Categories are matched by name; "Paid by" by
          name ({payer('p1')} if blank). Rows already in the app are skipped, so importing twice is safe.
        </p>
        <label className="btn-ghost w-full cursor-pointer">
          Choose CSV file…
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} onClick={(e) => (e.currentTarget.value = '')} />
        </label>
      </div>

      {preview && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Preview</h2>
          <p>
            <strong>{preview.rows.length}</strong> expenses, {rs(sum(preview.rows.map((r) => r.amount)))}
            {months.length > 0 && <> · {months.map((m) => monthLabel(m, true)).join(', ')}</>}
          </p>
          {preview.unknownCategories.length > 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
              New categories will be added: <strong>{preview.unknownCategories.join(', ')}</strong>. Set their budgets in Settings afterwards.
            </p>
          )}
          {overlap.length > 0 && (
            <label className="flex cursor-pointer gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              <span>
                <strong>Replace the {overlap.length} entries already in these months</strong> ({rs(sum(overlap.map((e) => e.amount)))}, paid by{' '}
                {[...new Set(overlap.map((e) => payer(e.paidBy)))].join(' & ')}). Use this when re-importing a corrected notebook. Untick to only add new rows.
              </span>
            </label>
          )}
          {preview.errors.length > 0 && (
            <details className="rounded-xl bg-red-50 p-3 text-sm dark:bg-red-950/40">
              <summary>{preview.errors.length} rows skipped</summary>
              <ul className="mt-2 list-disc pl-5">
                {preview.errors.slice(0, 30).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </details>
          )}
          <ul className="max-h-64 divide-y divide-slate-100 overflow-auto text-sm dark:divide-slate-800">
            {preview.rows.slice(0, 50).map((r, i) => (
              <li key={i} className="flex justify-between gap-2 py-1.5">
                <span className="min-w-0 truncate">
                  {fmtDate(r.date)} · {r.item} <span className="muted">· {preview.unknownCategories.includes(preview.sourceCategories[i]) ? preview.sourceCategories[i] : catName(r.categoryId)} · {payer(r.paidBy)}</span>
                </span>
                <span className="tnum shrink-0">{rs(r.amount)}</span>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => setPreview(null)}>Cancel</button>
            <button className="btn-primary" disabled={!preview.rows.length || busy} onClick={confirmImport}>
              Import {preview.rows.length}
            </button>
          </div>
        </div>
      )}
    </Page>
  );
}
