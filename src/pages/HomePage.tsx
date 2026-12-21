import React from 'react';
import { Plus, ClipboardList, Cloud, ArrowRight, AlertCircle } from 'lucide-react';
import {
  filterBills,
  formatLaoDate,
  formatLaoTime,
  formatMoney,
  getTodayIso,
  summarizeBills,
} from '../lib/billing';
import { StatusBadge } from '../components/StatusBadge';
import type { BillWithItems, Shop } from '../types';

interface HomePageProps {
  shop: Shop;
  bills: BillWithItems[];
  onStartNewBill: () => void;
  onOpenHistory: (filter: 'all' | 'unpaid') => void;
  onViewBill: (bill: BillWithItems) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  shop,
  bills,
  onStartNewBill,
  onOpenHistory,
  onViewBill,
}) => {
  const todayIso = getTodayIso();
  const todayBills = filterBills(bills, {
    period: 'today',
    status: 'all',
    search: '',
    todayIso,
  });
  const todaySummary = summarizeBills(todayBills);
  const allSummary = summarizeBills(bills);
  const totalUnpaidCount = allSummary.unpaidCount + allSummary.partialCount;

  const recentBills = bills.slice(0, 5);

  return (
    <div className="pb-28">
      {/* Navy Shop Header */}
      <header className="bg-[#1B3A5C] text-white px-4 pt-5 pb-6 rounded-b-[28px] shadow-md">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200 bg-white/10 px-2.5 py-1 rounded-full mb-1.5">
                <Cloud className="w-3.5 h-3.5" />
                <span>ບັນທຶກຄລາວແລ້ວ</span>
              </div>
              <h1 className="text-2xl font-bold leading-snug break-words">{shop.name}</h1>
              {shop.phone && (
                <p className="text-sm text-white/85 font-semibold tabular mt-0.5">
                  ໂທ: {shop.phone}
                </p>
              )}
            </div>
            <div className="text-right shrink-0 bg-white/15 px-3 py-1.5 rounded-xl border border-white/20">
              <div className="text-xs text-white/80 font-semibold">ມື້ນີ້</div>
              <div className="text-sm font-bold tabular">{formatLaoDate(todayIso)}</div>
            </div>
          </div>

          {/* 2 Big Summary Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white/15 rounded-2xl p-3.5 border border-white/25">
              <div className="text-sm font-semibold text-white/90">
                ຍອດຂາຍມື້ນີ້ ({todaySummary.count} ບິນ)
              </div>
              {todaySummary.thb.count === 0 && todaySummary.lak.count === 0 ? (
                <div className="text-2xl font-bold tabular mt-1">0 ບາດ</div>
              ) : (
                <div className="mt-1 space-y-0.5">
                  {todaySummary.thb.count > 0 && (
                    <div className="text-xl sm:text-2xl font-bold tabular leading-tight">
                      {formatMoney(todaySummary.thb.totalSales, 'THB')}
                    </div>
                  )}
                  {todaySummary.lak.count > 0 && (
                    <div className="text-base font-bold text-amber-200 tabular leading-tight">
                      {formatMoney(todaySummary.lak.totalSales, 'LAK')}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenHistory('unpaid')}
              className="text-left bg-[#FFF1F2] text-[#9F1239] rounded-2xl p-3.5 border-2 border-[#FDA4AF] cursor-pointer active:scale-[0.98] transition"
            >
              <div className="text-sm font-bold flex items-center gap-1">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>ຄ້າງຈ່າຍ ({totalUnpaidCount} ບິນ)</span>
              </div>
              {allSummary.thb.totalRemaining === 0 && allSummary.lak.totalRemaining === 0 ? (
                <div className="text-xl sm:text-2xl font-bold text-[#157A45] tabular mt-1">
                  ບໍ່ມີໜີ້ຄ້າງ
                </div>
              ) : (
                <div className="mt-1 space-y-0.5">
                  {allSummary.thb.totalRemaining > 0 && (
                    <div className="text-xl sm:text-2xl font-bold text-[#C1272D] tabular leading-tight">
                      {formatMoney(allSummary.thb.totalRemaining, 'THB')}
                    </div>
                  )}
                  {allSummary.lak.totalRemaining > 0 && (
                    <div className="text-base font-bold text-[#C1272D] tabular leading-tight">
                      {formatMoney(allSummary.lak.totalRemaining, 'LAK')}
                    </div>
                  )}
                </div>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        {/* GIANT Primary Action */}
        <button
          type="button"
          onClick={onStartNewBill}
          className="w-full min-h-[72px] rounded-3xl bg-[#C84B14] hover:bg-[#B23E0E] text-white font-bold text-2xl shadow-lg border-b-4 border-[#9C380C] flex items-center justify-center gap-3 cursor-pointer active:scale-[0.98] transition"
        >
          <span className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
            <Plus className="w-7 h-7" strokeWidth={3} />
          </span>
          <span>ອອກບິນໃໝ່</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenHistory('all')}
          className="w-full min-h-[58px] rounded-2xl bg-white hover:bg-[#FAF9F6] text-[#1B3A5C] font-bold text-lg border-2 border-[#1B3A5C]/25 flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.98] transition shadow-sm"
        >
          <ClipboardList className="w-6 h-6" />
          <span>ເບິ່ງປະຫວັດບິນທັງໝົດ ({bills.length})</span>
        </button>

        {/* Recent Bills */}
        <section className="pt-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#1A1C1E]">ບິນລ່າສຸດ</h2>
            {bills.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenHistory('all')}
                className="inline-flex items-center gap-1 text-base font-bold text-[#1B3A5C] hover:underline cursor-pointer"
              >
                <span>ເບິ່ງທັງໝົດ</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {recentBills.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-dashed border-[#DDD6C8] p-8 text-center space-y-2">
              <div className="text-4xl">🧾</div>
              <div className="text-lg font-bold text-[#1A1C1E]">ຍັງບໍ່ທັນມີບິນເທື່ອ</div>
              <p className="text-base text-[#525B66]">
                ກົດປຸ່ມສີສົ້ມ <strong className="text-[#C84B14]">"ອອກບິນໃໝ່"</strong> ດ້ານເທິງ
                ເພື່ອເລີ່ມສ້າງບິນທຳອິດໄດ້ເລີຍ
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentBills.map((bill) => {
                const summary = bill.bill_items
                  .map((i) => `${i.item_name} (${i.quantity} ${i.unit})`)
                  .join(', ');
                return (
                  <button
                    key={bill.id}
                    type="button"
                    onClick={() => onViewBill(bill)}
                    className="w-full text-left bg-white hover:bg-[#FAF9F6] rounded-2xl p-4 border-2 border-[#DDD6C8] shadow-sm cursor-pointer active:scale-[0.99] transition space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-lg font-bold text-[#1A1C1E] truncate">
                          {bill.customer_name || 'ລູກຄ້າທົ່ວໄປ'}
                        </div>
                        <div className="text-sm text-[#525B66] font-semibold tabular">
                          {formatLaoDate(bill.bill_date)} · {formatLaoTime(bill.created_at)} ·{' '}
                          {bill.bill_no}
                        </div>
                      </div>
                      <StatusBadge status={bill.payment_status} />
                    </div>
                    <p className="text-sm text-[#525B66] truncate">{summary || 'ລາຍການວັດສະດຸ'}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-[#EFECE4]">
                      <span className="text-sm font-bold text-[#525B66]">
                        {bill.payment_status === 'partial' ? (
                          <span className="text-[#C1272D] tabular">
                            ຄ້າງອີກ {formatMoney(bill.remaining_amount, bill.currency)}
                          </span>
                        ) : (
                          'ຍອດລວມ'
                        )}
                      </span>
                      <span className="text-xl font-bold text-[#1B3A5C] tabular">
                        {formatMoney(bill.total_amount, bill.currency)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
