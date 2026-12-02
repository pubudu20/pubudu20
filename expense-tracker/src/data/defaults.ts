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

/**
 * Stable ids for built-in categories so keyword hints and the car fund can find them.
 * The app only tracks shared household spending, so every category is shared
 * (split by the 70/30 setting). `kind` stays in the model in case that changes.
 */
export const DEFAULT_CATEGORIES: Category[] = [
  cat('rent', 'Rent', 'shared', 70000, 1),
  cat('groceries', 'Groceries', 'shared', 60000, 2),
  cat('food', 'Take out', 'shared', 15000, 3),
  cat('delivery', 'Food delivery', 'shared', 0, 4),
  cat('dining', 'Dining out', 'shared', 30000, 5),
  cat('hiruni', 'Gifts to Hiruni', 'shared', 0, 6),
  cat('gifts', 'Gifts to family & friends', 'shared', 8000, 7),
  cat('house', 'House maintenance', 'shared', 10000, 8),
  cat('utilities', 'Utilities & internet', 'shared', 12000, 9),
  cat('fuel', 'Fuel', 'shared', 22000, 10),
  cat('car', 'Car maintenance', 'shared', 25000, 11),
  cat('rides', 'PickMe', 'shared', 8000, 12),
  cat('tolls', 'Highway tolls', 'shared', 0, 13),
  cat('hwbus', 'Highway bus', 'shared', 0, 14),
  cat('metro', 'Metro bus', 'shared', 0, 15),
  cat('parking', 'Parking', 'shared', 0, 16),
  cat('transport', 'Transport', 'shared', 0, 17),
  cat('clothes', 'Clothes', 'shared', 0, 18),
  cat('medical', 'Medical', 'shared', 5000, 19),
  cat('misc', 'Miscellaneous', 'shared', 5000, 20),
];

/** Categories set up as sinking funds (v4). Their budget is the monthly set-aside. */
export const DEFAULT_FUNDS = ['car', 'house', 'transport', 'clothes', 'medical'];

/** v2 names of categories that were renamed to match the notebook (v3). */
export const RENAMED_FROM: Record<string, string[]> = {
  food: ['Food & takeaway'],
  dining: ['Dining out & dates'],
  gifts: ['Gifts, family & friends'],
  house: ['House supplies & maintenance'],
  car: ['Car maintenance & repairs'],
  rides: ['Rides & transport'],
  clothes: ['Clothes & personal'],
};

export function defaultSettings(): Settings {
  return {
    id: 'app',
    payerNames: { p1: 'Pubudu', p2: 'Hiruni' },
    incomeUsd: { p1: 2500, p2: 1200 },
    exchangeRate: 335,
    splitP1: 70,
    weddingFund: { opening: 0 },
    updatedAt: 0,
    dirty: 1,
  };
}

/** Keyword → category hints used before there is any history to learn from. */
export const KEYWORD_HINTS: Array<[RegExp, string]> = [
  [/\b(uber ?eats|pickme food|delivery)\b/i, 'delivery'],
  [/\b(toll|tolls|interchange|highway|expressway)\b/i, 'tolls'],
  [/\bmetro\b/i, 'metro'],
  [/\b(bus|train)\b/i, 'hwbus'],
  [/\b(park|parking|car ?park)\b/i, 'parking'],
  [/\b(pickme|uber|tuk|three.?wheel|taxi|kangaroo)\b/i, 'rides'],
  [/\b(cargills|keells|arpico|glomark|food ?city|laughs|spar|grocer|vegetable|veg|fish|market|bakery|milk)\b/i, 'groceries'],
  [/\b(fuel|petrol|diesel|ioc|ceypetco|lanka ioc|sinopec)\b/i, 'fuel'],
  [/\b(rent|landlord)\b/i, 'rent'],
  [/\b(ceb|leco|electricity|water|dialog|slt|mobitel|hutch|airtel|fibre|internet|wifi|reload|gas|litro|laugfs)\b/i, 'utilities'],
  [/\b(takeaway|take ?out|take away|parata|dose|dosa|pilawoos|kottu|bakers?|panda|wade|short ?eats|rice ?(and|&) ?curry)\b/i, 'food'],
  [/\b(restaurant|dinner|lunch|cafe|coffee|kfc|pizza|burger|movie|cinema)\b/i, 'dining'],
  [/\b(flowers?|dress|dresses|hiruni)\b/i, 'hiruni'],
  [/\b(pharmacy|osu|doctor|hospital|channel|clinic|medicine|dental|lab)\b/i, 'medical'],
  [/\b(service|repair|garage|tyre|tire|battery|oil change|mechanic|wingroad|car wash|insurance|revenue licen[cs]e)\b/i, 'car'],
  [/\b(gift|wedding|birthday|alms|dana|donation|almsgiving)\b/i, 'gifts'],
  [/\b(clothes|shirt|shoes|swimwear|fashion|nolimit|odel)\b/i, 'clothes'],
  [/\b(cleaning|detergent|soap|plumber|electrician|bulb|hardware|furniture|kitchen)\b/i, 'house'],
];
