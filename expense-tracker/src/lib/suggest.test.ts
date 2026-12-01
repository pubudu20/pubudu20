import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../data/defaults';
import type { Expense } from '../data/types';
import { buildItemMemory, suggestCategory } from './suggest';

const ids = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
const ex = (item: string, categoryId: string, t: number): Expense => ({
  id: item + t, date: '2026-11-01', item, categoryId, amount: 100, paidBy: 'p1', createdAt: t, updatedAt: 0, deleted: 0, dirty: 0,
});

describe('suggestCategory', () => {
  it('uses keyword hints with no history', () => {
    expect(suggestCategory('PickMe', [], ids)).toBe('rides');
    expect(suggestCategory('Cargills', [], ids)).toBe('groceries');
    expect(suggestCategory('fuel', [], ids)).toBe('fuel');
  });
  it('prefers what you have used before', () => {
    const mem = buildItemMemory([ex('Cargills', 'house', 1), ex('Cargills', 'house', 2), ex('Cargills', 'groceries', 3)]);
    expect(suggestCategory('cargills', mem, ids)).toBe('house');
  });
  it('matches partial typing against history', () => {
    const mem = buildItemMemory([ex('Ministry of Crab', 'dining', 1)]);
    expect(suggestCategory('minis', mem, ids)).toBe('dining');
  });
});
