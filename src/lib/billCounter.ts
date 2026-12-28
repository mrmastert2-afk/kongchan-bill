import { splitBillNo } from './billing';

/**
 * Remembers the highest bill number ever saved for each shop and month, apart
 * from the bill history. Deleting bills from history does not touch it, so the
 * next bill keeps counting up instead of reusing a deleted number.
 */

export interface CounterStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type SeqMap = Record<string, number>;

const KEY_PREFIX = 'kongchan.billSeq.';

function defaultStorage(): CounterStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // localStorage can be blocked; numbering then falls back to history only.
  }
  return null;
}

function readMap(storage: CounterStorage | null, shopId: string): SeqMap {
  if (!storage || !shopId) return {};
  try {
    const raw = storage.getItem(KEY_PREFIX + shopId);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as SeqMap) : {};
  } catch {
    return {};
  }
}

function writeMap(storage: CounterStorage | null, shopId: string, map: SeqMap): void {
  if (!storage || !shopId) return;
  try {
    storage.setItem(KEY_PREFIX + shopId, JSON.stringify(map));
  } catch {
    // Storage full or blocked: ignore, history-based numbering still works.
  }
}

/** Highest running number saved so far for this head ("B-202612-"), or 0. */
export function getLastIssuedSeq(
  shopId: string,
  head: string,
  storage: CounterStorage | null = defaultStorage()
): number {
  const value = Number(readMap(storage, shopId)[head]);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Records saved bill numbers. Only ever raises the stored number, so it is
 * safe to call with old bills (e.g. the whole history on app start).
 */
export function recordIssuedBillNos(
  shopId: string,
  billNos: string[],
  storage: CounterStorage | null = defaultStorage()
): void {
  if (!storage || !shopId) return;
  const map = readMap(storage, shopId);
  let changed = false;
  for (const no of billNos) {
    const parts = splitBillNo(no);
    if (!parts) continue;
    const current = Number(map[parts.head]) || 0;
    if (parts.seq > current) {
      map[parts.head] = parts.seq;
      changed = true;
    }
  }
  if (changed) writeMap(storage, shopId, map);
}
