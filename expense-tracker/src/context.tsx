import { createContext, useContext } from 'react';
import type { AppData } from './data/hooks';
import type { Category, PayerId } from './data/types';

export interface Ctx extends AppData {
  month: string;
  setMonth: (m: string) => void;
  navigate: (route: string) => void;
  toast: (msg: string, action?: { label: string; run: () => void }) => void;
  catName: (id: string) => string;
  cat: (id: string) => Category | undefined;
  payer: (p: PayerId) => string;
}

export const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}
