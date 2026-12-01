import { KEYWORD_HINTS } from '../data/defaults';
import type { Expense } from '../data/types';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export interface ItemMemory {
  item: string; // display form (most recent spelling)
  categoryId: string; // most frequently used category for this item
  count: number;
  lastUsed: number;
  lastAmount: number;
}

/** Build "remembered items" from history, most recent first. */
export function buildItemMemory(expenses: Expense[]): ItemMemory[] {
  const byItem = new Map<string, { item: string; cats: Map<string, number>; count: number; lastUsed: number; lastAmount: number }>();
  for (const e of expenses) {
    const key = norm(e.item);
    if (!key) continue;
    const t = e.createdAt || 0;
    let m = byItem.get(key);
    if (!m) {
      m = { item: e.item.trim(), cats: new Map(), count: 0, lastUsed: t, lastAmount: e.amount };
      byItem.set(key, m);
    }
    m.count++;
    m.cats.set(e.categoryId, (m.cats.get(e.categoryId) ?? 0) + 1);
    if (t >= m.lastUsed) {
      m.lastUsed = t;
      m.item = e.item.trim();
      m.lastAmount = e.amount;
    }
  }
  return [...byItem.values()]
    .map((m) => ({
      item: m.item,
      categoryId: [...m.cats.entries()].sort((a, b) => b[1] - a[1])[0][0],
      count: m.count,
      lastUsed: m.lastUsed,
      lastAmount: m.lastAmount,
    }))
    .sort((a, b) => b.lastUsed - a.lastUsed);
}

/**
 * Suggest a category for a typed item name:
 *  1. exact match on a remembered item
 *  2. a remembered item that starts with / contains the typed text (or vice versa)
 *  3. built-in keyword hints (PickMe → Rides, Cargills → Groceries, fuel → Fuel …)
 */
export function suggestCategory(text: string, memory: ItemMemory[], validIds: Set<string>): string | null {
  const q = norm(text);
  if (q.length < 2) return null;
  const ok = (id: string | undefined) => (id && validIds.has(id) ? id : null);

  const exact = memory.find((m) => norm(m.item) === q);
  if (exact && ok(exact.categoryId)) return exact.categoryId;

  const partial = memory
    .filter((m) => {
      const k = norm(m.item);
      return k.startsWith(q) || (q.length >= 3 && (k.includes(q) || q.includes(k)));
    })
    .sort((a, b) => b.count - a.count)[0];
  if (partial && ok(partial.categoryId)) return partial.categoryId;

  for (const [re, id] of KEYWORD_HINTS) if (re.test(q) && ok(id)) return id;
  return null;
}

/** Item names matching what's typed (for autocomplete chips). */
export function matchItems(text: string, memory: ItemMemory[], limit = 6): ItemMemory[] {
  const q = norm(text);
  if (!q) return memory.slice(0, limit);
  return memory.filter((m) => norm(m.item).includes(q) && norm(m.item) !== q).slice(0, limit);
}
