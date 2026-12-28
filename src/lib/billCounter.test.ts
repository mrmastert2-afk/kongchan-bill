import { describe, expect, it } from 'vitest';
import { getLastIssuedSeq, recordIssuedBillNos, type CounterStorage } from './billCounter';
import { billNoHead, generateNextBillNo, splitBillNo } from './billing';

function memoryStorage(): CounterStorage & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('splitBillNo', () => {
  it('splits head and running number', () => {
    expect(splitBillNo('B-202612-007')).toEqual({ head: 'B-202612-', seq: 7 });
    expect(splitBillNo('KC-202701-120')).toEqual({ head: 'KC-202701-', seq: 120 });
    expect(splitBillNo('no-number-here')).toBeNull();
    expect(splitBillNo('')).toBeNull();
  });
});

describe('bill counter', () => {
  const shopId = 'shop-1';
  const today = '2026-12-21';

  function nextNo(storage: CounterStorage, history: string[]): string {
    return generateNextBillNo(
      'B',
      today,
      history,
      getLastIssuedSeq(shopId, billNoHead('B', today), storage)
    );
  }

  it('does not repeat numbers after history is deleted', () => {
    const storage = memoryStorage();
    let history: string[] = [];

    // Make three bills.
    for (let i = 0; i < 3; i++) {
      const no = nextNo(storage, history);
      history = [no, ...history];
      recordIssuedBillNos(shopId, [no], storage);
    }
    expect(history).toEqual(['B-202612-003', 'B-202612-002', 'B-202612-001']);

    // Delete all history, then make another bill.
    history = [];
    expect(nextNo(storage, history)).toBe('B-202612-004');

    // Delete only the newest bill: its number is not reused either.
    history = ['B-202612-002', 'B-202612-001'];
    expect(nextNo(storage, history)).toBe('B-202612-004');
  });

  it('starts safely from bills that existed before the counter', () => {
    const storage = memoryStorage();
    recordIssuedBillNos(shopId, ['B-202612-005', 'B-202612-002', 'B-202611-040'], storage);
    expect(nextNo(storage, [])).toBe('B-202612-006');
    expect(getLastIssuedSeq(shopId, 'B-202611-', storage)).toBe(40);
  });

  it('never lowers the stored number and keeps shops apart', () => {
    const storage = memoryStorage();
    recordIssuedBillNos(shopId, ['B-202612-009'], storage);
    recordIssuedBillNos(shopId, ['B-202612-004'], storage);
    expect(getLastIssuedSeq(shopId, 'B-202612-', storage)).toBe(9);
    expect(getLastIssuedSeq('shop-2', 'B-202612-', storage)).toBe(0);
  });

  it('a new month still starts at 001', () => {
    const storage = memoryStorage();
    recordIssuedBillNos(shopId, ['B-202612-030'], storage);
    expect(
      generateNextBillNo('B', '2027-01-02', [], getLastIssuedSeq(shopId, billNoHead('B', '2027-01-02'), storage))
    ).toBe('B-202701-001');
  });

  it('works without storage', () => {
    recordIssuedBillNos(shopId, ['B-202612-009'], null);
    expect(getLastIssuedSeq(shopId, 'B-202612-', null)).toBe(0);
  });
});
