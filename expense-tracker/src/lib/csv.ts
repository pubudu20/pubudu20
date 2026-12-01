import type { Category, Expense, PayerId } from '../data/types';
import { fmtDate, parseDate } from './format';

/** RFC-4180-ish parser: handles quotes, escaped quotes, commas/newlines inside quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const esc = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const CSV_HEADERS = ['Date', 'Item', 'Category', 'Amount (Rs)', 'Paid by'];
const EXTRA_HEADERS = ['Note', 'One-off', 'Wedding fund'];

export function toCsv(expenses: Expense[], categories: Category[], payerNames: Record<PayerId, string>): string {
  const cats = new Map(categories.map((c) => [c.id, c.name]));
  const sorted = [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  const lines = [
    [...CSV_HEADERS, ...EXTRA_HEADERS].join(','),
    ...sorted.map((e) =>
      [
        fmtDate(e.date),
        e.item,
        cats.get(e.categoryId) ?? 'Miscellaneous',
        e.amount,
        payerNames[e.paidBy],
        e.note ?? '',
        e.oneOff ? 'yes' : '',
        e.fromWeddingFund ? 'yes' : '',
      ]
        .map(esc)
        .join(','),
    ),
  ];
  return lines.join('\r\n') + '\r\n';
}

export interface ImportRow {
  date: string;
  item: string;
  categoryId: string;
  amount: number;
  paidBy: PayerId;
  note?: string;
  oneOff?: boolean;
  fromWeddingFund?: boolean;
}

export interface ImportResult {
  rows: ImportRow[];
  /** The category name as written in the file, for each row (parallel to `rows`). */
  sourceCategories: string[];
  errors: string[];
  /** Category names in the file that didn't match — those rows went to `fallbackCategoryId`. */
  unknownCategories: string[];
}

const truthy = (s: string | undefined) => !!s && /^(y|yes|true|1|x)$/i.test(s.trim());

export function parseAmount(s: string): number | null {
  const cleaned = s.replace(/rs\.?|lkr|,|\s/gi, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(Math.abs(n)) : null;
}

export function importCsv(
  text: string,
  categories: Category[],
  payerNames: Record<PayerId, string>,
  fallbackCategoryId: string,
): ImportResult {
  const all = parseCsv(text);
  const errors: string[] = [];
  const unknown = new Set<string>();
  if (!all.length) return { rows: [], sourceCategories: [], errors: ['The file is empty.'], unknownCategories: [] };

  const header = all[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const hasHeader = col('date') >= 0;
  const ix = hasHeader
    ? {
        date: col('date'),
        item: col('item', 'description'),
        category: col('category'),
        amount: col('amount'),
        paidBy: col('paid by', 'payer', 'paid'),
        note: col('note'),
        oneOff: col('one-off', 'one off', 'oneoff'),
        wedding: col('wedding'),
      }
    : { date: 0, item: 1, category: 2, amount: 3, paidBy: 4, note: -1, oneOff: -1, wedding: -1 };

  const catByName = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c.id]));
  const payerByName = new Map<string, PayerId>([
    [payerNames.p1.trim().toLowerCase(), 'p1'],
    [payerNames.p2.trim().toLowerCase(), 'p2'],
  ]);

  const rows: ImportRow[] = [];
  const sourceCategories: string[] = [];
  (hasHeader ? all.slice(1) : all).forEach((r, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const get = (j: number) => (j >= 0 ? (r[j] ?? '').trim() : '');
    const date = parseDate(get(ix.date));
    const amount = parseAmount(get(ix.amount));
    if (!date) return void errors.push(`Line ${line}: can't read date "${get(ix.date)}" (use DD/MM/YYYY)`);
    if (amount === null || amount === 0) return void errors.push(`Line ${line}: can't read amount "${get(ix.amount)}"`);

    const catName = get(ix.category);
    let categoryId = catByName.get(catName.toLowerCase());
    if (!categoryId && catName.length >= 4) {
      // tolerate a shortened name like "Utilities" for "Utilities & internet" (only when it's unambiguous)
      const loose = categories.filter((c) => c.name.toLowerCase().startsWith(catName.toLowerCase()));
      if (loose.length === 1) categoryId = loose[0].id;
    }
    if (!categoryId) {
      if (catName) unknown.add(catName);
      categoryId = fallbackCategoryId;
    }
    const payer = payerByName.get(get(ix.paidBy).toLowerCase()) ?? 'p1';
    const noteParts = [get(ix.note), !catByName.has(catName.toLowerCase()) && unknown.has(catName) ? `(was "${catName}")` : '']
      .filter(Boolean)
      .join(' ');
    sourceCategories.push(catName);
    rows.push({
      date,
      item: get(ix.item) || catName || 'Expense',
      categoryId,
      amount,
      paidBy: payer,
      note: noteParts || undefined,
      oneOff: truthy(get(ix.oneOff)) || undefined,
      fromWeddingFund: truthy(get(ix.wedding)) || undefined,
    });
  });
  return { rows, sourceCategories, errors, unknownCategories: [...unknown] };
}

/** Key used to skip rows that are already in the database when re-importing. */
export const dedupeKey = (e: { date: string; item: string; amount: number; categoryId: string }) =>
  `${e.date}|${e.item.trim().toLowerCase()}|${e.amount}|${e.categoryId}`;
