import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './defaults';
import { importCsv } from '../lib/csv';
import { settleUp, sum } from '../lib/calc';
import type { Expense } from './types';

// The history file is personal data and may be kept out of the repo; these checks only apply when it's present.
const file = new URL('./history/expenses-2026-09-to-11.csv', import.meta.url);
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const names = { p1: 'Pubudu', p2: 'Hiruni' };

describe.skipIf(!text)('bundled notebook history', () => {
  const r = importCsv(text, DEFAULT_CATEGORIES, names, 'misc');
  const total = (m: string) => sum(r.rows.filter((x) => x.date.startsWith(m)).map((x) => x.amount));

  it('imports every row cleanly into existing categories', () => {
    expect(r.errors).toEqual([]);
    expect(r.unknownCategories).toEqual([]);
    expect(r.rows).toHaveLength(94);
  });

  it('matches the notebook totals', () => {
    expect(total('2026-09')).toBe(70000);
    expect(total('2026-10') + total('2026-09')).toBe(300165); // notebook page total (incl. September rent)
    expect(total('2026-11')).toBe(246993); // notebook page total
  });

  it('works out October settle-up', () => {
    const ex = r.rows.map((x, i) => ({ ...x, id: String(i), createdAt: i, updatedAt: 0, deleted: 0, dirty: 0 }) as Expense);
    const oct = settleUp(DEFAULT_CATEGORIES, ex, [], '2026-10', 70);
    expect(oct.paid.p2).toBe(0); // Hiruni's rows are left out; her totals get added from the Settle screen
    expect(oct.p2OwesP1).toBe(69049); // 30% of Rs 230,165
  });
});
