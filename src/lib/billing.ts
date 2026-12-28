import type { BillWithItems, Currency, PaymentStatus, PeriodFilter } from '../types';

export interface BillLineInput {
  quantity: number;
  unit_price: number;
}

export interface BillTotals {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  totalLakEquivalent: number;
  paidLakEquivalent: number;
  remainingLakEquivalent: number;
}

function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function calculateLineTotal(quantity: number, unitPrice: number): number {
  const q = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const p = Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0;
  return roundMoney(q * p);
}

export function calculateBillTotals(params: {
  items: BillLineInput[];
  deliveryFee: number;
  discount: number;
  paymentStatus: PaymentStatus;
  paidAmountInput: number;
  currency: Currency;
  exchangeRate: number;
}): BillTotals {
  const subtotal = roundMoney(
    params.items.reduce((sum, item) => sum + calculateLineTotal(item.quantity, item.unit_price), 0)
  );
  const deliveryFee = roundMoney(Math.max(0, Number(params.deliveryFee) || 0));
  const discount = roundMoney(Math.max(0, Number(params.discount) || 0));
  const totalAmount = roundMoney(Math.max(0, subtotal + deliveryFee - discount));

  let paidAmount = 0;
  if (params.paymentStatus === 'paid') {
    paidAmount = totalAmount;
  } else if (params.paymentStatus === 'partial') {
    const raw = Math.max(0, Number(params.paidAmountInput) || 0);
    paidAmount = roundMoney(Math.min(totalAmount, raw));
  } else {
    paidAmount = 0;
  }

  const remainingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));
  const rate = Number(params.exchangeRate) > 0 ? Number(params.exchangeRate) : 1;

  const totalLakEquivalent =
    params.currency === 'THB' ? Math.round(totalAmount * rate) : Math.round(totalAmount);
  const paidLakEquivalent =
    params.currency === 'THB' ? Math.round(paidAmount * rate) : Math.round(paidAmount);
  const remainingLakEquivalent =
    params.currency === 'THB' ? Math.round(remainingAmount * rate) : Math.round(remainingAmount);

  return {
    subtotal,
    deliveryFee,
    discount,
    totalAmount,
    paidAmount,
    remainingAmount,
    totalLakEquivalent,
    paidLakEquivalent,
    remainingLakEquivalent,
  };
}

export function convertUnitPrice(
  priceThb: number,
  targetCurrency: Currency,
  exchangeRate: number
): number {
  const base = Number.isFinite(priceThb) && priceThb >= 0 ? priceThb : 0;
  if (targetCurrency === 'THB') return roundMoney(base);
  const rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 660;
  const raw = base * rate;
  // Round LAK catalog prices nicely to nearest 1,000 kip (or 100 kip for tiny items like blocks)
  if (raw >= 10000) return Math.round(raw / 1000) * 1000;
  return Math.round(raw / 100) * 100;
}

export function formatNumber(value: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  const hasDecimals = Math.abs(n - Math.round(n)) > 0.0001;
  return n.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
}

export function formatQty(value: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function currencyLabel(currency: Currency): string {
  return currency === 'LAK' ? 'ກີບ' : 'ບາດ';
}

export function currencySymbol(currency: Currency): string {
  return currency === 'LAK' ? 'ກີບ' : 'ບາດ';
}

export function formatMoney(amount: number, currency: Currency): string {
  return `${formatNumber(amount)} ${currencyLabel(currency)}`;
}

export function formatLaoDate(isoDate: string): string {
  if (!isoDate) return '';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatLaoTime(isoTimestamp?: string): string {
  const date = isoTimestamp ? new Date(isoTimestamp) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthIso(): string {
  return getTodayIso().slice(0, 7);
}

/** The part of a bill number before its running number, e.g. "B-202612-". */
export function billNoHead(prefix: string, dateIso: string): string {
  const safePrefix = (prefix || 'B').trim().toUpperCase();
  const ym = (dateIso || getTodayIso()).slice(0, 7).replace('-', '');
  return `${safePrefix}-${ym}-`;
}

/**
 * Splits a bill number such as "B-202612-007" into its head ("B-202612-")
 * and running number (7). Returns null when it has no numeric tail.
 */
export function splitBillNo(billNo: string): { head: string; seq: number } | null {
  const match = /^(.*-)(\d+)$/.exec((billNo || '').trim());
  if (!match) return null;
  const seq = parseInt(match[2], 10);
  if (!Number.isFinite(seq)) return null;
  return { head: match[1], seq };
}

/**
 * Next bill number for the month. `lastIssuedSeq` is the highest running
 * number ever saved for this head (kept apart from the history list), so a
 * number is never handed out again after bills are deleted.
 */
export function generateNextBillNo(
  prefix: string,
  dateIso: string,
  existingBillNos: string[],
  lastIssuedSeq = 0
): string {
  const head = billNoHead(prefix, dateIso);
  let maxSeq = Number.isFinite(lastIssuedSeq) && lastIssuedSeq > 0 ? Math.floor(lastIssuedSeq) : 0;
  for (const no of existingBillNos) {
    if (no && no.startsWith(head)) {
      const tail = no.slice(head.length);
      const parsed = parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return `${head}${String(maxSeq + 1).padStart(3, '0')}`;
}

export interface BillFilterOptions {
  period: PeriodFilter;
  customDate?: string; // YYYY-MM-DD
  customMonth?: string; // YYYY-MM
  status: PaymentStatus | 'all';
  search: string;
  todayIso?: string;
}

export function filterBills(bills: BillWithItems[], opts: BillFilterOptions): BillWithItems[] {
  const today = opts.todayIso || getTodayIso();
  const thisMonth = today.slice(0, 7);
  const thisYear = today.slice(0, 4);
  const query = opts.search.trim().toLowerCase();

  return bills.filter((bill) => {
    const billDate = bill.bill_date.slice(0, 10);
    if (opts.period === 'today' && billDate !== today) return false;
    if (opts.period === 'month' && !billDate.startsWith(thisMonth)) return false;
    if (opts.period === 'year' && !billDate.startsWith(thisYear)) return false;
    if (opts.period === 'custom_date' && opts.customDate && billDate !== opts.customDate) {
      return false;
    }
    if (opts.period === 'custom_month' && opts.customMonth && !billDate.startsWith(opts.customMonth)) {
      return false;
    }

    if (opts.status !== 'all' && bill.payment_status !== opts.status) return false;

    if (query) {
      const hay = [
        bill.bill_no,
        bill.customer_name,
        bill.customer_phone,
        bill.customer_location,
        bill.notes,
        ...bill.bill_items.map((it) => it.item_name),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });
}

export interface CurrencyTotals {
  totalSales: number;
  totalCollected: number;
  totalRemaining: number;
  count: number;
}

export interface BillsSummary {
  count: number;
  unpaidCount: number;
  partialCount: number;
  paidCount: number;
  thb: CurrencyTotals;
  lak: CurrencyTotals;
}

export function summarizeBills(bills: BillWithItems[]): BillsSummary {
  const summary: BillsSummary = {
    count: bills.length,
    unpaidCount: 0,
    partialCount: 0,
    paidCount: 0,
    thb: { totalSales: 0, totalCollected: 0, totalRemaining: 0, count: 0 },
    lak: { totalSales: 0, totalCollected: 0, totalRemaining: 0, count: 0 },
  };

  for (const b of bills) {
    if (b.payment_status === 'paid') summary.paidCount += 1;
    else if (b.payment_status === 'partial') summary.partialCount += 1;
    else summary.unpaidCount += 1;

    const bucket = b.currency === 'LAK' ? summary.lak : summary.thb;
    bucket.count += 1;
    bucket.totalSales = roundMoney(bucket.totalSales + Number(b.total_amount || 0));
    bucket.totalCollected = roundMoney(bucket.totalCollected + Number(b.paid_amount || 0));
    bucket.totalRemaining = roundMoney(bucket.totalRemaining + Number(b.remaining_amount || 0));
  }

  return summary;
}

export type RevenueGroupBy = 'day' | 'month' | 'year';

export interface RevenuePeriodRow {
  key: string; // YYYY-MM-DD | YYYY-MM | YYYY
  label: string;
  count: number;
  thb: CurrencyTotals;
  lak: CurrencyTotals;
}

export function formatRevenuePeriodLabel(key: string, groupBy: RevenueGroupBy): string {
  if (groupBy === 'day') return formatLaoDate(key);
  if (groupBy === 'month') {
    const [y, m] = key.split('-');
    return y && m ? `ເດືອນ ${m}/${y}` : key;
  }
  return `ປີ ${key}`;
}

export function groupRevenueByPeriod(
  bills: BillWithItems[],
  groupBy: RevenueGroupBy
): RevenuePeriodRow[] {
  const map = new Map<string, BillWithItems[]>();
  for (const bill of bills) {
    const iso = (bill.bill_date || '').slice(0, 10);
    if (!iso) continue;
    const key =
      groupBy === 'day' ? iso : groupBy === 'month' ? iso.slice(0, 7) : iso.slice(0, 4);
    const list = map.get(key) || [];
    list.push(bill);
    map.set(key, list);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, groupBills]) => {
      const s = summarizeBills(groupBills);
      return {
        key,
        label: formatRevenuePeriodLabel(key, groupBy),
        count: s.count,
        thb: s.thb,
        lak: s.lak,
      };
    });
}

export function getProductPopularityMap(
  bills: BillWithItems[]
): { byId: Map<string, number>; byName: Map<string, number> } {
  const byId = new Map<string, number>();
  const byName = new Map<string, number>();
  for (const bill of bills) {
    for (const item of bill.bill_items || []) {
      if (item.product_id) {
        byId.set(item.product_id, (byId.get(item.product_id) || 0) + 1);
      }
      const key = (item.item_name || '').trim();
      if (key) {
        byName.set(key, (byName.get(key) || 0) + 1);
      }
    }
  }
  return { byId, byName };
}

export function getOrderCountForProduct(
  product: { id: string; name: string },
  pop: { byId: Map<string, number>; byName: Map<string, number> }
): number {
  const byIdCount = pop.byId.get(product.id) || 0;
  const byNameCount = pop.byName.get(product.name.trim()) || 0;
  return Math.max(byIdCount, byNameCount);
}
