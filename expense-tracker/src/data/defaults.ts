import type { Category, CategoryKind, Settings } from './types';

const base = { updatedAt: 0, deleted: 0 as const, dirty: 1 as const };

const cat = (id: string, name: string, kind: CategoryKind, budget: number, order: number): Category => ({
  ...base,
  id,
  name,
  kind,
  budget,
  order,
});

/** Stable ids for built-in categories so keyword hints and the car fund can find them. */
export const DEFAULT_CATEGORIES: Category[] = [
  cat('rent', 'Rent', 'shared', 70000, 1),
  cat('groceries', 'Groceries', 'shared', 60000, 2),
  cat('utilities', 'Utilities & internet', 'shared', 12000, 3),
  cat('house', 'House supplies & maintenance', 'shared', 10000, 4),
  cat('dining', 'Dining out & dates', 'shared', 30000, 5),
  cat('gifts', 'Gifts, family & friends', 'shared', 8000, 6),
  cat('fuel', 'Fuel', 'personal', 22000, 7),
  cat('rides', 'Rides & transport', 'personal', 8000, 8),
  cat('car', 'Car maintenance & repairs', 'personal', 25000, 9),
  cat('clothes', 'Clothes & personal', 'personal', 8000, 10),
  cat('medical', 'Medical', 'personal', 5000, 11),
  cat('misc', 'Miscellaneous', 'personal', 5000, 12),
];

export function defaultSettings(currentMonth: string): Settings {
  return {
    id: 'app',
    payerNames: { p1: 'Pubudu', p2: 'Hiruni' },
    incomeUsd: { p1: 2500, p2: 1200 },
    exchangeRate: 335,
    splitP1: 70,
    carFund: { categoryId: 'car', monthly: 25000, startMonth: currentMonth, opening: 0 },
    weddingFund: { opening: 0 },
    updatedAt: 0,
    dirty: 1,
  };
}

/** Keyword → category hints used before there is any history to learn from. */
export const KEYWORD_HINTS: Array<[RegExp, string]> = [
  [/\b(pickme|uber|bus|train|tuk|three.?wheel|toll|taxi|kangaroo|parking)\b/i, 'rides'],
  [/\b(cargills|keells|arpico|glomark|food ?city|laughs|spar|grocer|vegetable|veg|fish|market|bakery|milk|rice)\b/i, 'groceries'],
  [/\b(fuel|petrol|diesel|ioc|ceypetco|lanka ioc|sinopec)\b/i, 'fuel'],
  [/\b(rent|landlord)\b/i, 'rent'],
  [/\b(ceb|leco|electricity|water|dialog|slt|mobitel|hutch|airtel|fibre|internet|wifi|reload|gas|litro|laugfs)\b/i, 'utilities'],
  [/\b(restaurant|dinner|lunch|cafe|coffee|kfc|pizza|burger|kottu|movie|cinema|date|uber ?eats|pickme food)\b/i, 'dining'],
  [/\b(pharmacy|osu|doctor|hospital|channel|clinic|medicine|dental|lab)\b/i, 'medical'],
  [/\b(service|repair|garage|tyre|tire|battery|oil change|mechanic|wingroad|car wash|insurance|revenue licen[cs]e)\b/i, 'car'],
  [/\b(gift|wedding|birthday|alms|dana|donation|almsgiving)\b/i, 'gifts'],
  [/\b(clothes|shirt|shoes|saloon|salon|haircut|cosmetic|odel|nolimit|fashion bug)\b/i, 'clothes'],
  [/\b(cleaning|detergent|soap|plumber|electrician|bulb|hardware|furniture|kitchen)\b/i, 'house'],
];
