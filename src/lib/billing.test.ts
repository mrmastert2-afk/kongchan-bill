import { describe, expect, it } from 'vitest';
import {
  calculateBillTotals,
  calculateLineTotal,
  convertUnitPrice,
  filterBills,
  formatLaoDate,
  formatLaoTime,
  formatMoney,
  formatNumber,
  generateNextBillNo,
  groupRevenueByPeriod,
  summarizeBills,
} from './billing';
import { buildBillDriveFileName } from './gdrive';
import type { BillWithItems } from '../types';

function makeBill(overrides: Partial<BillWithItems>): BillWithItems {
  return {
    id: 'id-1',
    shop_id: 'shop-1',
    bill_no: 'B-202612-001',
    bill_date: '2026-12-21',
    customer_name: 'ອ້າຍຄຳພັນ',
    customer_phone: '02055551111',
    customer_location: 'ບ້ານດົງໂດກ',
    currency: 'THB',
    exchange_rate: 660,
    show_lak_conversion: false,
    subtotal: 9000,
    delivery_fee: 300,
    discount: 0,
    total_amount: 9300,
    payment_status: 'paid',
    paid_amount: 9300,
    remaining_amount: 0,
    show_qr: true,
    notes: '',
    created_at: '2026-12-21T10:00:00Z',
    updated_at: '2026-12-21T10:00:00Z',
    bill_items: [
      {
        id: 'it-1',
        bill_id: 'id-1',
        product_id: 'p-1',
        item_name: 'ເສົາປູນ 18×18 ຊມ (ຍາວ 5 ແມັດ)',
        unit: 'ຕົ້ນ',
        quantity: 6,
        unit_price: 1500,
        line_total: 9000,
        sort_order: 0,
      },
    ],
    ...overrides,
  };
}

describe('calculateLineTotal', () => {
  it('handles integer and decimal quantities', () => {
    expect(calculateLineTotal(6, 1500)).toBe(9000);
    expect(calculateLineTotal(1.5, 650)).toBe(975);
    expect(calculateLineTotal(2.5, 180.5)).toBe(451.25);
  });

  it('clamps negative values to zero', () => {
    expect(calculateLineTotal(-2, 100)).toBe(0);
    expect(calculateLineTotal(2, -100)).toBe(0);
  });
});

describe('calculateBillTotals', () => {
  it('calculates paid bill with delivery and LAK equivalent', () => {
    const res = calculateBillTotals({
      items: [
        { quantity: 6, unit_price: 1500 },
        { quantity: 10, unit_price: 165 },
      ],
      deliveryFee: 300,
      discount: 0,
      paymentStatus: 'paid',
      paidAmountInput: 0,
      currency: 'THB',
      exchangeRate: 660,
    });
    expect(res.subtotal).toBe(10650);
    expect(res.totalAmount).toBe(10950);
    expect(res.paidAmount).toBe(10950);
    expect(res.remainingAmount).toBe(0);
    expect(res.totalLakEquivalent).toBe(7227000);
  });

  it('calculates partial deposit and remaining balance', () => {
    const res = calculateBillTotals({
      items: [{ quantity: 4, unit_price: 1500 }],
      deliveryFee: 200,
      discount: 200,
      paymentStatus: 'partial',
      paidAmountInput: 2500,
      currency: 'THB',
      exchangeRate: 660,
    });
    expect(res.totalAmount).toBe(6000);
    expect(res.paidAmount).toBe(2500);
    expect(res.remainingAmount).toBe(3500);
    expect(res.remainingLakEquivalent).toBe(2310000);
  });

  it('clamps partial deposit so it never exceeds total', () => {
    const res = calculateBillTotals({
      items: [{ quantity: 1, unit_price: 1000 }],
      deliveryFee: 0,
      discount: 0,
      paymentStatus: 'partial',
      paidAmountInput: 5000,
      currency: 'THB',
      exchangeRate: 660,
    });
    expect(res.paidAmount).toBe(1000);
    expect(res.remainingAmount).toBe(0);
  });

  it('clamps discount so total never goes below zero', () => {
    const res = calculateBillTotals({
      items: [{ quantity: 1, unit_price: 500 }],
      deliveryFee: 0,
      discount: 999,
      paymentStatus: 'unpaid',
      paidAmountInput: 200,
      currency: 'THB',
      exchangeRate: 660,
    });
    expect(res.totalAmount).toBe(0);
    expect(res.paidAmount).toBe(0);
    expect(res.remainingAmount).toBe(0);
  });
});

describe('convertUnitPrice', () => {
  it('keeps THB unchanged and rounds LAK cleanly', () => {
    expect(convertUnitPrice(1500, 'THB', 660)).toBe(1500);
    expect(convertUnitPrice(1500, 'LAK', 660)).toBe(990000);
    expect(convertUnitPrice(165, 'LAK', 660)).toBe(109000);
    expect(convertUnitPrice(8, 'LAK', 660)).toBe(5300);
  });
});

describe('formatting and bill numbers', () => {
  it('formats numbers, money, and Lao dates', () => {
    expect(formatNumber(12950)).toBe('12,950');
    expect(formatMoney(1500, 'THB')).toBe('1,500 ບາດ');
    expect(formatMoney(990000, 'LAK')).toBe('990,000 ກີບ');
    expect(formatLaoDate('2026-12-21')).toBe('21/12/2026');
    expect(formatLaoTime('2026-12-21T08:05:00')).toBe('08:05');
  });

  it('generates sequential monthly bill numbers', () => {
    expect(generateNextBillNo('B', '2026-12-21', [])).toBe('B-202612-001');
    expect(
      generateNextBillNo('B', '2026-12-21', ['B-202612-001', 'B-202612-009', 'B-202611-050'])
    ).toBe('B-202612-010');
  });

  it('keeps counting from the last saved number after history is deleted', () => {
    expect(generateNextBillNo('B', '2026-12-21', [], 9)).toBe('B-202612-010');
    expect(generateNextBillNo('B', '2026-12-21', ['B-202612-003'], 9)).toBe('B-202612-010');
    expect(generateNextBillNo('B', '2026-12-21', ['B-202612-012'], 9)).toBe('B-202612-013');
  });
});

describe('filterBills and summarizeBills', () => {
  const sample: BillWithItems[] = [
    makeBill({ id: '1', bill_no: 'B-202612-001', bill_date: '2026-12-21', total_amount: 3000, paid_amount: 3000, remaining_amount: 0, payment_status: 'paid', currency: 'THB' }),
    makeBill({ id: '2', bill_no: 'B-202612-002', bill_date: '2026-12-21', customer_name: 'ປ້າສີພອນ', total_amount: 5000, paid_amount: 2000, remaining_amount: 3000, payment_status: 'partial', currency: 'THB' }),
    makeBill({ id: '3', bill_no: 'B-202612-003', bill_date: '2026-12-05', customer_name: 'ຊ່າງບຸນມີ', total_amount: 1000000, paid_amount: 0, remaining_amount: 1000000, payment_status: 'unpaid', currency: 'LAK' }),
    makeBill({ id: '4', bill_no: 'B-202611-012', bill_date: '2026-11-18', total_amount: 1500, paid_amount: 0, remaining_amount: 1500, payment_status: 'unpaid', currency: 'THB' }),
  ];

  it('filters by period, status, and search term', () => {
    expect(filterBills(sample, { period: 'today', status: 'all', search: '', todayIso: '2026-12-21' })).toHaveLength(2);
    expect(filterBills(sample, { period: 'month', status: 'all', search: '', todayIso: '2026-12-21' })).toHaveLength(3);
    expect(filterBills(sample, { period: 'year', status: 'unpaid', search: '', todayIso: '2026-12-21' })).toHaveLength(2);
    expect(filterBills(sample, { period: 'all', status: 'all', search: 'ສີພອນ', todayIso: '2026-12-21' })).toHaveLength(1);
    expect(filterBills(sample, { period: 'custom_month', customMonth: '2026-11', status: 'all', search: '' })).toHaveLength(1);
  });

  it('summarizes THB and LAK separately without mixing currencies', () => {
    const s = summarizeBills(sample);
    expect(s.count).toBe(4);
    expect(s.paidCount).toBe(1);
    expect(s.partialCount).toBe(1);
    expect(s.unpaidCount).toBe(2);
    expect(s.thb.totalSales).toBe(9500);
    expect(s.thb.totalCollected).toBe(5000);
    expect(s.thb.totalRemaining).toBe(4500);
    expect(s.lak.totalSales).toBe(1000000);
    expect(s.lak.totalRemaining).toBe(1000000);
  });

  it('groups revenue cleanly by day, month, and year', () => {
    const byDay = groupRevenueByPeriod(sample, 'day');
    expect(byDay).toHaveLength(3);
    expect(byDay[0].key).toBe('2026-12-21');
    expect(byDay[0].label).toBe('21/12/2026');
    expect(byDay[0].count).toBe(2);
    expect(byDay[0].thb.totalSales).toBe(8000);
    expect(byDay[0].thb.totalCollected).toBe(5000);
    expect(byDay[0].thb.totalRemaining).toBe(3000);

    const byMonth = groupRevenueByPeriod(sample, 'month');
    expect(byMonth).toHaveLength(2);
    expect(byMonth[0].key).toBe('2026-12');
    expect(byMonth[0].label).toBe('ເດືອນ 12/2026');
    expect(byMonth[0].thb.totalSales).toBe(8000);
    expect(byMonth[0].lak.totalSales).toBe(1000000);

    const byYear = groupRevenueByPeriod(sample, 'year');
    expect(byYear).toHaveLength(1);
    expect(byYear[0].key).toBe('2026');
    expect(byYear[0].label).toBe('ປີ 2026');
    expect(byYear[0].thb.totalSales).toBe(9500);
    expect(byYear[0].lak.totalSales).toBe(1000000);
  });
});

describe('buildBillDriveFileName', () => {
  it('builds safe Lao filenames with bill number, customer, and status', () => {
    expect(buildBillDriveFileName('B-202612-001', 'ອ້າຍຄຳພັນ (ບ້ານດົງ)', 'paid')).toBe(
      'B-202612-001_ອ້າຍຄຳພັນ_(ບ້ານດົງ)_ຈ່າຍແລ້ວ.jpg'
    );
    expect(buildBillDriveFileName('B-202612-002', '', 'partial')).toBe('B-202612-002_ມັດຈຳ.jpg');
    expect(buildBillDriveFileName('B/2026:01', 'A/B:C', 'unpaid')).toBe(
      'B-2026-01_ABC_ຍັງບໍ່ຈ່າຍ.jpg'
    );
  });
});
