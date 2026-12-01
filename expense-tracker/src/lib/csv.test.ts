import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../data/defaults';
import { importCsv, parseCsv, toCsv } from './csv';
import { fmtDate, parseDate, rs } from './format';

const names = { p1: 'Pubudu', p2: 'Hiruni' };

describe('format', () => {
  it('formats rupees', () => {
    expect(rs(12500)).toBe('Rs 12,500');
    expect(rs(0)).toBe('Rs 0');
    expect(rs(-500)).toBe('−Rs 500');
  });
  it('parses and prints DD/MM/YYYY', () => {
    expect(parseDate('03/11/2026')).toBe('2026-11-03');
    expect(parseDate('3/11/26')).toBe('2026-11-03');
    expect(parseDate('2026-11-03')).toBe('2026-11-03');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(fmtDate('2026-11-03')).toBe('03/11/2026');
  });
});

describe('csv', () => {
  it('parses quoted fields', () => {
    expect(parseCsv('a,"b, c","d ""e"""\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });

  it('imports the spreadsheet format', () => {
    const text = `Date,Item,Category,Amount (Rs),Paid by
01/10/2026,Rent,Rent,"70,000",Pubudu
05/10/2026,PickMe,PickMe,Rs 640,hiruni
06/10/2026,Mystery,Pets,1200,
07/10/2026,Dialog,Utilities,4990,Pubudu
08/10/2026,Toll,Highway,200,Pubudu
bad date,X,Rent,1,Pubudu`;
    const r = importCsv(text, DEFAULT_CATEGORIES, names, 'misc');
    expect(r.rows).toHaveLength(5);
    expect(r.rows[0]).toMatchObject({ date: '2026-10-01', item: 'Rent', categoryId: 'rent', amount: 70000, paidBy: 'p1' });
    expect(r.rows[1]).toMatchObject({ categoryId: 'rides', amount: 640, paidBy: 'p2' });
    expect(r.rows[2]).toMatchObject({ categoryId: 'misc', paidBy: 'p1' });
    expect(r.rows[3]).toMatchObject({ categoryId: 'utilities' }); // unambiguous short name
    expect(r.rows[4]).toMatchObject({ categoryId: 'misc' }); // "Highway" is ambiguous (tolls / bus) → not guessed
    expect(r.unknownCategories).toEqual(['Pets', 'Highway']);
    expect(r.errors).toHaveLength(1);
  });

  it('round-trips export → import', () => {
    const e = {
      id: '1', date: '2026-11-13', item: 'Washing machine, 8kg', categoryId: 'house', amount: 145000, paidBy: 'p1' as const,
      fromWeddingFund: true, oneOff: true, note: 'Samsung', createdAt: 1, updatedAt: 0, deleted: 0 as const, dirty: 0 as const,
    };
    const csv = toCsv([e], DEFAULT_CATEGORIES, names);
    expect(csv.split('\r\n')[0]).toBe('Date,Item,Category,Amount (Rs),Paid by,Note,One-off,Wedding fund');
    const back = importCsv(csv, DEFAULT_CATEGORIES, names, 'misc').rows[0];
    expect(back).toMatchObject({ date: e.date, item: e.item, categoryId: 'house', amount: 145000, paidBy: 'p1', oneOff: true, fromWeddingFund: true, note: 'Samsung' });
  });
});
