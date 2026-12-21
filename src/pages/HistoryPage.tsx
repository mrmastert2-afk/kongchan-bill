import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Printer,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  filterBills,
  formatLaoDate,
  formatLaoTime,
  formatMoney,
  getCurrentMonthIso,
  getTodayIso,
  groupRevenueByPeriod,
  summarizeBills,
  type RevenueGroupBy,
} from '../lib/billing';
import { deleteBill, updateBillPayment } from '../lib/api';
import { downloadBillImage, renderBillToBlob, shareBillImage } from '../lib/exportBill';
import { deleteBillImageFromGDrive, uploadBillImageToGDrive } from '../lib/gdrive';
import { BillReceiptCard } from '../components/BillReceiptCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import type { BillWithItems, PaymentStatus, PeriodFilter, Shop } from '../types';

interface HistoryPageProps {
  shop: Shop;
  bills: BillWithItems[];
  initialStatusFilter?: PaymentStatus | 'all';
  selectedBill: BillWithItems | null;
  onSelectBill: (bill: BillWithItems | null) => void;
  onBillUpdated: (updated: BillWithItems) => void;
  onBillDeleted: (billId: string) => void;
  onEditBill: (bill: BillWithItems) => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  shop,
  bills,
  initialStatusFilter = 'all',
  selectedBill,
  onSelectBill,
  onBillUpdated,
  onBillDeleted,
  onEditBill,
  onToast,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [customMode, setCustomMode] = useState<'date' | 'month'>('date');
  const [customDate, setCustomDate] = useState(getTodayIso());
  const [customMonth, setCustomMonth] = useState(getCurrentMonthIso());
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>(initialStatusFilter);
  const [search, setSearch] = useState('');

  const [partialInput, setPartialInput] = useState('');
  const [showPartialBox, setShowPartialBox] = useState(false);
  const [showRevenueReport, setShowRevenueReport] = useState(false);
  const [revenueGroupBy, setRevenueGroupBy] = useState<RevenueGroupBy>('day');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillWithItems | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const modalReceiptRef = useRef<HTMLDivElement | null>(null);

  const effectivePeriod: PeriodFilter =
    period === 'custom_date' || period === 'custom_month'
      ? customMode === 'date'
        ? 'custom_date'
        : 'custom_month'
      : period;

  const periodOnlyBills = useMemo(
    () =>
      filterBills(bills, {
        period: effectivePeriod,
        customDate,
        customMonth,
        status: 'all',
        search,
      }),
    [bills, effectivePeriod, customDate, customMonth, search]
  );

  const periodSummary = useMemo(() => summarizeBills(periodOnlyBills), [periodOnlyBills]);

  const filteredBills = useMemo(
    () =>
      statusFilter === 'all'
        ? periodOnlyBills
        : periodOnlyBills.filter((b) => b.payment_status === statusFilter),
    [periodOnlyBills, statusFilter]
  );

  const filteredSummary = useMemo(() => summarizeBills(filteredBills), [filteredBills]);

  const todaySummary = useMemo(
    () =>
      summarizeBills(
        filterBills(bills, { period: 'today', status: 'all', search: '' })
      ),
    [bills]
  );

  const monthSummary = useMemo(
    () =>
      summarizeBills(
        filterBills(bills, { period: 'month', status: 'all', search: '' })
      ),
    [bills]
  );

  const yearSummary = useMemo(
    () =>
      summarizeBills(
        filterBills(bills, { period: 'year', status: 'all', search: '' })
      ),
    [bills]
  );

  const revenueRows = useMemo(
    () => groupRevenueByPeriod(bills, revenueGroupBy),
    [bills, revenueGroupBy]
  );

  const syncModalBillToDrive = async (bill: BillWithItems, silent = true) => {
    if (!shop.gdrive_webhook_url?.trim()) return;
    // Wait briefly so BillReceiptCard re-renders with the new status stamp before PNG capture
    await new Promise((resolve) => window.setTimeout(resolve, 180));
    if (!modalReceiptRef.current) return;
    try {
      const pngBlob = await renderBillToBlob(modalReceiptRef.current);
      const res = await uploadBillImageToGDrive({
        webhookUrl: shop.gdrive_webhook_url,
        secret: shop.gdrive_secret,
        rootFolder: shop.gdrive_root_folder,
        billNo: bill.bill_no,
        billDate: bill.bill_date,
        customerName: bill.customer_name,
        paymentStatus: bill.payment_status,
        pngBlob,
      });
      if (!silent) {
        onToast(`ອັບໂຫຼດຮູບລົງ Google Drive (${res.folderPath}) ແລ້ວ!`, 'success');
      }
    } catch (err) {
      if (!silent) {
        onToast(
          err instanceof Error ? err.message : 'ອັບໂຫຼດຂຶ້ນ Google Drive ບໍ່ສຳເລັດ',
          'error'
        );
      }
    }
  };

  const handleChangeStatus = async (bill: BillWithItems, nextStatus: PaymentStatus) => {
    if (nextStatus === 'partial') {
      setPartialInput(
        bill.paid_amount > 0 && bill.paid_amount < bill.total_amount
          ? String(bill.paid_amount)
          : String(Math.round(bill.total_amount / 2))
      );
      setShowPartialBox(true);
      return;
    }
    setShowPartialBox(false);
    setUpdatingId(bill.id);
    try {
      const paidAmt = nextStatus === 'paid' ? bill.total_amount : 0;
      const updated = await updateBillPayment(bill.id, nextStatus, bill.total_amount, paidAmt);
      onBillUpdated(updated);
      if (selectedBill?.id === bill.id) {
        onSelectBill(updated);
        if (shop.gdrive_webhook_url?.trim() && shop.gdrive_auto_upload) {
          void syncModalBillToDrive(updated, true);
        }
      }
      const label = nextStatus === 'paid' ? 'ຈ່າຍແລ້ວ' : 'ຍັງບໍ່ທັນຈ່າຍ';
      onToast(`ປ່ຽນສະຖານະບິນ ${bill.bill_no} ເປັນ "${label}" ແລ້ວ!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ອັບເດດສະຖານະບໍ່ສຳເລັດ', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkPaid = async (bill: BillWithItems) => {
    await handleChangeStatus(bill, 'paid');
  };

  const handleSavePartial = async (bill: BillWithItems) => {
    const amt = parseFloat(partialInput);
    if (!Number.isFinite(amt) || amt < 0) {
      onToast('ກະລຸນາໃສ່ຈຳນວນເງິນມັດຈຳໃຫ້ຖືກຕ້ອງ', 'error');
      return;
    }
    const nextStatus: PaymentStatus =
      amt >= bill.total_amount ? 'paid' : amt <= 0 ? 'unpaid' : 'partial';
    setUpdatingId(bill.id);
    try {
      const updated = await updateBillPayment(bill.id, nextStatus, bill.total_amount, amt);
      onBillUpdated(updated);
      onSelectBill(updated);
      setShowPartialBox(false);
      if (shop.gdrive_webhook_url?.trim() && shop.gdrive_auto_upload) {
        void syncModalBillToDrive(updated, true);
      }
      onToast('ອັບເດດຍອດການຈ່າຍເງິນແລ້ວ!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ອັບເດດຍອດບໍ່ສຳເລັດ', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBill(deleteTarget.id);
      let driveDeleted = false;
      let driveWarn = '';
      if (shop.gdrive_webhook_url?.trim()) {
        try {
          await deleteBillImageFromGDrive({
            webhookUrl: shop.gdrive_webhook_url,
            secret: shop.gdrive_secret,
            rootFolder: shop.gdrive_root_folder,
            billNo: deleteTarget.bill_no,
            billDate: deleteTarget.bill_date,
          });
          driveDeleted = true;
        } catch (driveErr) {
          driveWarn =
            driveErr instanceof Error ? driveErr.message : 'ລຶບໃນ Google Drive ບໍ່ສຳເລັດ';
        }
      }
      onBillDeleted(deleteTarget.id);
      if (selectedBill?.id === deleteTarget.id) onSelectBill(null);
      if (driveDeleted) {
        onToast(`ລຶບບິນ ${deleteTarget.bill_no} ອອກຈາກລະບົບ ແລະ Google Drive ແລ້ວ!`, 'info');
      } else if (driveWarn) {
        onToast(
          `ລຶບບິນ ${deleteTarget.bill_no} ໃນລະບົບແລ້ວ (Google Drive: ${driveWarn})`,
          'info'
        );
      } else {
        onToast(`ລຶບບິນ ${deleteTarget.bill_no} ແລ້ວ`, 'info');
      }
      setDeleteTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ລຶບບິນບໍ່ສຳເລັດ', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleModalShare = async (bill: BillWithItems) => {
    if (!modalReceiptRef.current) return;
    setExporting(true);
    try {
      const outcome = await shareBillImage(modalReceiptRef.current, bill.bill_no, shop.name);
      if (outcome === 'shared') onToast('ສົ່ງຮູບບິນສຳເລັດ!', 'success');
      else if (outcome === 'downloaded')
        onToast('ບັນທຶກຮູບບິນແລ້ວ — ສົ່ງທາງ WhatsApp/Messenger ໄດ້ເລີຍ!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ສ້າງຮູບບິນບໍ່ສຳເລັດ', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleModalDownload = async (bill: BillWithItems) => {
    if (!modalReceiptRef.current) return;
    setExporting(true);
    try {
      await downloadBillImage(modalReceiptRef.current, bill.bill_no);
      onToast('ບັນທຶກຮູບບິນລົງມືຖືແລ້ວ!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ບັນທຶກຮູບບໍ່ສຳເລັດ', 'error');
    } finally {
      setExporting(false);
    }
  };

  const isCustomActive = period === 'custom_date' || period === 'custom_month';

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="no-print bg-[#1B3A5C] text-white px-4 pt-4 pb-4 sticky top-0 z-30 shadow-md">
        <div className="max-w-2xl mx-auto space-y-3">
          <h1 className="text-xl font-bold">📋 ປະຫວັດບິນ & ຕິດຕາມບິນຄ້າງຈ່າຍ</h1>
          <div className="grid grid-cols-4 gap-1.5 bg-white/15 p-1 rounded-2xl">
            {(
              [
                ['today', 'ມື້ນີ້'],
                ['month', 'ເດືອນນີ້'],
                ['year', 'ປີນີ້'],
                ['custom_date', 'ເລືອກວັນ'],
              ] as [PeriodFilter, string][]
            ).map(([k, lbl]) => {
              const active = k === 'custom_date' ? isCustomActive : period === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPeriod(k)}
                  className={`min-h-[44px] rounded-xl text-sm font-bold cursor-pointer transition ${
                    active ? 'bg-white text-[#1B3A5C] shadow' : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          {isCustomActive && (
            <div className="bg-white/10 rounded-2xl p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCustomMode('date')}
                  className={`min-h-[38px] rounded-xl text-sm font-bold cursor-pointer ${
                    customMode === 'date' ? 'bg-[#F59E0B] text-[#1A1C1E]' : 'bg-white/15 text-white'
                  }`}
                >
                  ຕາມວັນທີ
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode('month')}
                  className={`min-h-[38px] rounded-xl text-sm font-bold cursor-pointer ${
                    customMode === 'month' ? 'bg-[#F59E0B] text-[#1A1C1E]' : 'bg-white/15 text-white'
                  }`}
                >
                  ຕາມເດືອນ
                </button>
              </div>
              {customMode === 'date' ? (
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-white text-[#1A1C1E] font-bold text-base tabular"
                />
              ) : (
                <input
                  type="month"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-white text-[#1A1C1E] font-bold text-base tabular"
                />
              )}
            </div>
          )}
        </div>
      </header>

      <main className="no-print max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Revenue Summary Panel (Today / Month / Year + Breakdown Table) */}
        <section className="bg-white rounded-3xl border-2 border-[#DDD6C8] shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRevenueReport((v) => !v)}
            className="w-full px-4 py-3.5 bg-[#EBF2FA] hover:bg-[#DCE8F6] flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold text-[#1B3A5C]">
              <BarChart3 className="w-5 h-5" />
              <span>📊 ສະຫຼຸບລາຍຮັບ (ຕໍ່ມື້ / ຕໍ່ເດືອນ / ຕໍ່ປີ)</span>
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-[#1B3A5C]">
              <span>{showRevenueReport ? 'ເຊື່ອງ' : 'ເບິ່ງລາຍລະອຽດ'}</span>
              {showRevenueReport ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </span>
          </button>

          {/* Always-visible quick 3-period overview (Today / This Month / This Year) */}
          <div className="p-3.5 grid grid-cols-3 gap-2 border-t border-[#E5E0D5]">
            {(
              [
                ['ມື້ນີ້', todaySummary, 'today'],
                ['ເດືອນນີ້', monthSummary, 'month'],
                ['ປີນີ້', yearSummary, 'year'],
              ] as const
            ).map(([label, sum, targetPeriod]) => (
              <button
                key={label}
                type="button"
                onClick={() => setPeriod(targetPeriod)}
                className={`text-left p-2.5 rounded-2xl border-2 cursor-pointer transition ${
                  period === targetPeriod
                    ? 'bg-[#FFFBF7] border-[#C84B14]'
                    : 'bg-[#FAF9F6] border-[#E5E0D5] hover:border-[#1B3A5C]/40'
                }`}
              >
                <div className="text-xs font-bold text-[#525B66]">
                  {label} ({sum.count})
                </div>
                {sum.thb.count === 0 && sum.lak.count === 0 ? (
                  <div className="text-sm sm:text-base font-bold text-[#1B3A5C] tabular mt-0.5">
                    0 ບາດ
                  </div>
                ) : (
                  <div className="mt-0.5 space-y-0.5">
                    {sum.thb.count > 0 && (
                      <div className="text-sm sm:text-base font-bold text-[#1B3A5C] tabular leading-tight">
                        {formatMoney(sum.thb.totalSales, 'THB')}
                      </div>
                    )}
                    {sum.lak.count > 0 && (
                      <div className="text-xs sm:text-sm font-bold text-[#1D4ED8] tabular leading-tight">
                        {formatMoney(sum.lak.totalSales, 'LAK')}
                      </div>
                    )}
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Expandable Detailed Breakdown by Day / Month / Year */}
          {showRevenueReport && (
            <div className="px-3.5 pb-4 pt-1 border-t border-[#EFECE4] space-y-3">
              <div className="grid grid-cols-3 gap-1.5 bg-[#F1EFE9] p-1 rounded-2xl">
                {(
                  [
                    ['day', '📅 ລາຍມື້'],
                    ['month', '🗓️ ລາຍເດືອນ'],
                    ['year', '📆 ລາຍປີ'],
                  ] as [RevenueGroupBy, string][]
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRevenueGroupBy(k)}
                    className={`min-h-[42px] rounded-xl text-sm font-bold cursor-pointer transition ${
                      revenueGroupBy === k
                        ? 'bg-[#1B3A5C] text-white shadow'
                        : 'text-[#525B66] hover:text-[#1A1C1E]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {revenueRows.length === 0 ? (
                <div className="py-4 text-center text-sm font-bold text-[#525B66]">
                  ຍັງບໍ່ມີຂໍ້ມູນລາຍຮັບ
                </div>
              ) : (
                <div className="divide-y divide-[#EFECE4] max-h-[340px] overflow-y-auto">
                  {revenueRows.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => {
                        if (revenueGroupBy === 'day') {
                          setCustomMode('date');
                          setCustomDate(row.key);
                          setPeriod('custom_date');
                        } else if (revenueGroupBy === 'month') {
                          setCustomMode('month');
                          setCustomMonth(row.key);
                          setPeriod('custom_month');
                        } else {
                          setPeriod('year');
                        }
                      }}
                      className="w-full text-left py-2.5 px-1 hover:bg-[#FAF9F6] rounded-xl flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-base font-bold text-[#1A1C1E] tabular">
                          {row.label}
                        </div>
                        <div className="text-xs font-semibold text-[#525B66]">
                          {row.count} ບິນ · ກົດເພື່ອເບິ່ງບິນ
                        </div>
                      </div>
                      <div className="text-right space-y-0.5 shrink-0">
                        {row.thb.count > 0 && (
                          <div>
                            <div className="text-base font-bold text-[#1B3A5C] tabular">
                              {formatMoney(row.thb.totalSales, 'THB')}
                            </div>
                            <div className="text-xs font-semibold tabular">
                              <span className="text-[#157A45]">
                                ເກັບແລ້ວ {formatMoney(row.thb.totalCollected, 'THB')}
                              </span>
                              {row.thb.totalRemaining > 0 && (
                                <span className="text-[#C1272D] ml-1.5">
                                  · ຄ້າງ {formatMoney(row.thb.totalRemaining, 'THB')}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                        {row.lak.count > 0 && (
                          <div>
                            <div className="text-sm font-bold text-[#1D4ED8] tabular">
                              {formatMoney(row.lak.totalSales, 'LAK')}
                            </div>
                            <div className="text-xs font-semibold tabular">
                              <span className="text-[#157A45]">
                                ເກັບແລ້ວ {formatMoney(row.lak.totalCollected, 'LAK')}
                              </span>
                              {row.lak.totalRemaining > 0 && (
                                <span className="text-[#C1272D] ml-1.5">
                                  · ຄ້າງ {formatMoney(row.lak.totalRemaining, 'LAK')}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Search */}
        <div className="relative">
          <Search className="w-5 h-5 text-[#525B66] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ຄົ້ນຫາຊື່ລູກຄ້າ, ເບີໂທ ຫຼື ເລກບິນ..."
            className="w-full min-h-[54px] pl-12 pr-10 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base font-semibold"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl cursor-pointer"
              aria-label="ລ້າງຄຳຄົ້ນຫາ"
            >
              <X className="w-5 h-5 text-[#525B66]" />
            </button>
          )}
        </div>

        {/* Status Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(
            [
              ['all', `ທັງໝົດ (${periodSummary.count})`],
              ['unpaid', `🔴 ຍັງບໍ່ຈ່າຍ (${periodSummary.unpaidCount})`],
              ['partial', `🟡 ມັດຈຳ (${periodSummary.partialCount})`],
              ['paid', `✅ ຈ່າຍແລ້ວ (${periodSummary.paidCount})`],
            ] as [PaymentStatus | 'all', string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`shrink-0 min-h-[46px] px-3.5 rounded-2xl text-sm font-bold border-2 cursor-pointer transition ${
                statusFilter === k
                  ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                  : 'bg-white text-[#1A1C1E] border-[#DDD6C8]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Summary Cards (THB & LAK separated cleanly) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="bg-white rounded-2xl p-3.5 border-2 border-[#DDD6C8]">
            <div className="text-xs font-bold text-[#525B66]">
              ຍອດຂາຍ ({filteredSummary.count} ບິນ)
            </div>
            {filteredSummary.thb.count === 0 && filteredSummary.lak.count === 0 ? (
              <div className="text-lg font-bold text-[#1B3A5C] tabular mt-0.5">0 ບາດ</div>
            ) : (
              <>
                {filteredSummary.thb.count > 0 && (
                  <div className="text-lg font-bold text-[#1B3A5C] tabular mt-0.5">
                    {formatMoney(filteredSummary.thb.totalSales, 'THB')}
                  </div>
                )}
                {filteredSummary.lak.count > 0 && (
                  <div className="text-sm font-bold text-[#1B3A5C] tabular">
                    {formatMoney(filteredSummary.lak.totalSales, 'LAK')}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="bg-[#E7F6EE] rounded-2xl p-3.5 border-2 border-[#157A45]/25">
            <div className="text-xs font-bold text-[#157A45]">ເກັບເງິນໄດ້ແລ້ວ</div>
            {filteredSummary.thb.count === 0 && filteredSummary.lak.count === 0 ? (
              <div className="text-lg font-bold text-[#157A45] tabular mt-0.5">0 ບາດ</div>
            ) : (
              <>
                {filteredSummary.thb.count > 0 && (
                  <div className="text-lg font-bold text-[#157A45] tabular mt-0.5">
                    {formatMoney(filteredSummary.thb.totalCollected, 'THB')}
                  </div>
                )}
                {filteredSummary.lak.count > 0 && (
                  <div className="text-sm font-bold text-[#157A45] tabular">
                    {formatMoney(filteredSummary.lak.totalCollected, 'LAK')}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="bg-[#FFF1F2] rounded-2xl p-3.5 border-2 border-[#FDA4AF]">
            <div className="text-xs font-bold text-[#9F1239]">ຍັງຄ້າງຈ່າຍ</div>
            {filteredSummary.thb.count === 0 && filteredSummary.lak.count === 0 ? (
              <div className="text-lg font-bold text-[#C1272D] tabular mt-0.5">0 ບາດ</div>
            ) : (
              <>
                {filteredSummary.thb.count > 0 && (
                  <div className="text-lg font-bold text-[#C1272D] tabular mt-0.5">
                    {formatMoney(filteredSummary.thb.totalRemaining, 'THB')}
                  </div>
                )}
                {filteredSummary.lak.count > 0 && (
                  <div className="text-sm font-bold text-[#C1272D] tabular">
                    {formatMoney(filteredSummary.lak.totalRemaining, 'LAK')}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Bills List */}
        {filteredBills.length === 0 ? (
          <div className="bg-white rounded-3xl border-2 border-dashed border-[#DDD6C8] p-8 text-center space-y-2">
            <div className="text-4xl">📭</div>
            <div className="text-lg font-bold text-[#1A1C1E]">ບໍ່ພົບບິນໃນຊ່ວງເວລານີ້</div>
            <p className="text-sm text-[#525B66]">
              ລອງກົດປ່ຽນຊ່ວງເວລາ (ເຊັ່ນ "ປີນີ້") ຫຼື ລ້າງຕົວກັ່ນຕອງ
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBills.map((bill) => {
              const itemsPreview = bill.bill_items
                .map((it) => `${it.item_name} (${it.quantity} ${it.unit})`)
                .join(', ');
              return (
                <div
                  key={bill.id}
                  className="bg-white rounded-2xl p-4 border-2 border-[#DDD6C8] shadow-sm space-y-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBill(bill);
                      setShowPartialBox(false);
                      setPartialInput(String(bill.paid_amount || ''));
                    }}
                    className="w-full text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-lg font-bold text-[#1A1C1E] truncate">
                          {bill.customer_name || 'ລູກຄ້າທົ່ວໄປ'}
                        </div>
                        <div className="text-sm text-[#525B66] font-semibold tabular">
                          📅 {formatLaoDate(bill.bill_date)} · 🕒 {formatLaoTime(bill.created_at)} ·{' '}
                          {bill.bill_no}
                        </div>
                      </div>
                      <StatusBadge status={bill.payment_status} />
                    </div>
                    <p className="text-sm text-[#525B66] line-clamp-2">{itemsPreview}</p>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#EFECE4]">
                    <div>
                      <div className="text-xs font-semibold text-[#525B66]">ຍອດບິນ</div>
                      <div className="text-xl font-bold text-[#1B3A5C] tabular">
                        {formatMoney(bill.total_amount, bill.currency)}
                      </div>
                    </div>

                    {bill.payment_status !== 'paid' ? (
                      <div className="text-right space-y-1">
                        <div className="text-xs font-bold text-[#C1272D] tabular">
                          ຄ້າງ {formatMoney(bill.remaining_amount, bill.currency)}
                        </div>
                        <button
                          type="button"
                          disabled={updatingId === bill.id}
                          onClick={() => void handleMarkPaid(bill)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#157A45] hover:bg-[#116337] text-white font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>ໝາຍວ່າຈ່າຍຄົບ</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectBill(bill);
                          setShowPartialBox(false);
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#EBF2FA] text-[#1B3A5C] font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>ເບິ່ງ / ສົ່ງບິນ</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Bill Detail & Re-Share Modal */}
      {selectedBill && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[1px] overflow-y-auto p-1.5 sm:p-5 print-only-wrapper"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-lg mx-auto bg-[#F6F4EF] rounded-3xl shadow-2xl overflow-hidden print-only-wrapper">
            {/* Modal Bar */}
            <div className="no-print bg-[#1B3A5C] text-white px-4 py-3.5 flex items-center justify-between gap-2">
              <div className="font-bold text-lg truncate">ໃບບິນ {selectedBill.bill_no}</div>
              <button
                type="button"
                onClick={() => {
                  onSelectBill(null);
                  setShowPartialBox(false);
                }}
                aria-label="ປິດ"
                className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-2.5 sm:p-4 space-y-4 print-only-wrapper">
              <BillReceiptCard
                innerRef={modalReceiptRef}
                shop={shop}
                receipt={{
                  bill_no: selectedBill.bill_no,
                  bill_date: selectedBill.bill_date,
                  created_at: selectedBill.created_at,
                  customer_name: selectedBill.customer_name,
                  customer_phone: selectedBill.customer_phone,
                  customer_location: selectedBill.customer_location,
                  currency: selectedBill.currency,
                  exchange_rate: selectedBill.exchange_rate,
                  show_lak_conversion: selectedBill.show_lak_conversion,
                  items: selectedBill.bill_items.map((it) => ({
                    item_name: it.item_name,
                    unit: it.unit,
                    quantity: it.quantity,
                    unit_price: it.unit_price,
                    line_total: it.line_total,
                  })),
                  subtotal: selectedBill.subtotal,
                  delivery_fee: selectedBill.delivery_fee,
                  discount: selectedBill.discount,
                  total_amount: selectedBill.total_amount,
                  payment_status: selectedBill.payment_status,
                  paid_amount: selectedBill.paid_amount,
                  remaining_amount: selectedBill.remaining_amount,
                  show_qr: selectedBill.show_qr,
                  notes: selectedBill.notes,
                }}
              />

              {/* Action Buttons */}
              <div className="no-print space-y-2.5">
                {/* 3-State Payment Status Switcher */}
                <div className="bg-white rounded-2xl p-3.5 border-2 border-[#DDD6C8] space-y-2.5">
                  <div className="text-sm font-bold text-[#1B3A5C]">
                    💰 ປັບປ່ຽນສະຖານະການຈ່າຍເງິນ
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={updatingId === selectedBill.id}
                      onClick={() => void handleChangeStatus(selectedBill, 'paid')}
                      className={`min-h-[64px] px-2 rounded-2xl border-2 font-bold text-sm flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-95 disabled:opacity-60 ${
                        selectedBill.payment_status === 'paid'
                          ? 'bg-[#157A45] text-white border-[#0F5A32] shadow'
                          : 'bg-[#E7F6EE] text-[#157A45] border-[#157A45]/35'
                      }`}
                    >
                      <span className="text-xl leading-none">✅</span>
                      <span>ຈ່າຍແລ້ວ</span>
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === selectedBill.id}
                      onClick={() => void handleChangeStatus(selectedBill, 'partial')}
                      className={`min-h-[64px] px-2 rounded-2xl border-2 font-bold text-sm flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-95 disabled:opacity-60 ${
                        selectedBill.payment_status === 'partial' || showPartialBox
                          ? 'bg-[#D98200] text-white border-[#A65E00] shadow'
                          : 'bg-[#FEF3DC] text-[#A65E00] border-[#D98200]/40'
                      }`}
                    >
                      <span className="text-xl leading-none">🟡</span>
                      <span>ມັດຈຳ</span>
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === selectedBill.id}
                      onClick={() => void handleChangeStatus(selectedBill, 'unpaid')}
                      className={`min-h-[64px] px-2 rounded-2xl border-2 font-bold text-sm flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-95 disabled:opacity-60 ${
                        selectedBill.payment_status === 'unpaid'
                          ? 'bg-[#C1272D] text-white border-[#991B1B] shadow'
                          : 'bg-[#FDECEE] text-[#C1272D] border-[#C1272D]/35'
                      }`}
                    >
                      <span className="text-xl leading-none">🔴</span>
                      <span>ຍັງບໍ່ຈ່າຍ</span>
                    </button>
                  </div>

                  {showPartialBox && (
                    <div className="p-3 rounded-2xl bg-[#FFFBEB] border-2 border-[#D98200]/60 space-y-2">
                      <label className="block text-sm font-bold text-[#9A5800]">
                        ໃສ່ຍອດເງິນທີ່ຈ່າຍແລ້ວ ({selectedBill.currency === 'LAK' ? 'ກີບ' : 'ບາດ'})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={partialInput}
                        onChange={(e) => setPartialInput(e.target.value)}
                        className="w-full min-h-[50px] px-3 rounded-xl border-2 border-[#D98200] bg-white text-xl font-bold tabular"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPartialBox(false)}
                          className="min-h-[46px] rounded-xl bg-white border-2 border-[#DDD6C8] font-bold cursor-pointer"
                        >
                          ຍົກເລີກ
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === selectedBill.id}
                          onClick={() => void handleSavePartial(selectedBill)}
                          className="min-h-[46px] rounded-xl bg-[#D98200] text-white font-bold cursor-pointer disabled:opacity-60"
                        >
                          ບັນທຶກຍອດມັດຈຳ
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleModalShare(selectedBill)}
                  className="w-full min-h-[58px] rounded-2xl bg-[#1B3A5C] text-white font-bold text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-5 h-5" />
                  <span>{exporting ? 'ກຳລັງສ້າງຮູບ...' : 'ສົ່ງຮູບບິນ (WhatsApp / Messenger)'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => void handleModalDownload(selectedBill)}
                    className="min-h-[50px] rounded-2xl bg-white border-2 border-[#DDD6C8] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-5 h-5" />
                    <span>ບັນທຶກຮູບ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[50px] rounded-2xl bg-white border-2 border-[#DDD6C8] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-5 h-5" />
                    <span>ປິ້ນ / PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const bill = selectedBill;
                      onSelectBill(null);
                      onEditBill(bill);
                    }}
                    className="min-h-[50px] rounded-2xl bg-[#EBF2FA] text-[#1B3A5C] border-2 border-[#1B3A5C]/25 font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Edit3 className="w-5 h-5" />
                    <span>ແກ້ໄຂບິນ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedBill)}
                    className="min-h-[50px] rounded-2xl bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/30 font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>ລຶບບິນ</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ຢືນຢັນການລຶບບິນ?"
        message={`ຕ້ອງການລຶບບິນ ${deleteTarget?.bill_no || ''} ອອກຈາກລະບົບ${shop.gdrive_webhook_url?.trim() ? ' ແລະ ລຶບຮູບບິນໃນ Google Drive' : ''} ແທ້ບໍ່?`}
        confirmText="ລຶບບິນເລີຍ"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
