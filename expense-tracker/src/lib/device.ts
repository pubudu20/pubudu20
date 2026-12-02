import type { PayerId } from '../data/types';

/** Who uses this phone: the default "Paid by" on the Add screen. Stored on the phone only (not synced). */
export function getMyPayer(): PayerId {
  try {
    return localStorage.getItem('myPayer') === 'p2' ? 'p2' : 'p1';
  } catch {
    return 'p1';
  }
}

export function setMyPayer(p: PayerId): void {
  try {
    localStorage.setItem('myPayer', p);
  } catch {
    /* private mode */
  }
}
