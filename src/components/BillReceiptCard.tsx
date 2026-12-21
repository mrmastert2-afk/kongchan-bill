import React from 'react';
import {
  currencyLabel,
  formatLaoDate,
  formatLaoTime,
  formatNumber,
  formatQty,
} from '../lib/billing';
import type { Currency, PaymentStatus, Shop } from '../types';

export interface ReceiptLine {
  item_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface ReceiptData {
  bill_no: string;
  bill_date: string;
  created_at?: string;
  customer_name: string;
  customer_phone: string;
  customer_location: string;
  currency: Currency;
  exchange_rate: number;
  show_lak_conversion: boolean;
  items: ReceiptLine[];
  subtotal: number;
  delivery_fee: number;
  discount: number;
  total_amount: number;
  payment_status: PaymentStatus;
  paid_amount: number;
  remaining_amount: number;
  show_qr: boolean;
  notes: string;
}

interface BillReceiptCardProps {
  shop: Shop;
  receipt: ReceiptData;
  innerRef?: React.RefObject<HTMLDivElement | null>;
}

export const BillReceiptCard: React.FC<BillReceiptCardProps> = ({ shop, receipt, innerRef }) => {
  const unitLabel = currencyLabel(receipt.currency);
  const showLakLine = receipt.currency === 'THB' && receipt.show_lak_conversion;
  const totalLak = Math.round(receipt.total_amount * (receipt.exchange_rate || 660));
  const remainingLak = Math.round(receipt.remaining_amount * (receipt.exchange_rate || 660));

  const stamp =
    receipt.payment_status === 'paid'
      ? {
          text: 'ຈ່າຍແລ້ວ',
          style: 'border-[#157A45] text-[#157A45] bg-[#E7F6EE]',
        }
      : receipt.payment_status === 'partial'
        ? {
            text: 'ມັດຈຳແລ້ວ',
            style: 'border-[#C77700] text-[#9A5800] bg-[#FEF3DC]',
          }
        : {
            text: 'ຍັງບໍ່ທັນຈ່າຍ',
            style: 'border-[#C1272D] text-[#C1272D] bg-[#FDECEE]',
          };

  const hasCustomer =
    receipt.customer_name.trim() ||
    receipt.customer_phone.trim() ||
    receipt.customer_location.trim();

  // Match QR strictly to bill currency: THB bill -> THB QR only; LAK bill -> LAK QR only.
  const showThbQr = receipt.currency === 'THB' && Boolean(shop.qr_image_data);
  const showLakQr = receipt.currency === 'LAK' && Boolean(shop.qr_lak_image_data);
  const shouldRenderQr = receipt.show_qr && (showThbQr || showLakQr);

  return (
    <div
      ref={innerRef}
      className="bill-print-area bg-white text-[#1A1C1E] rounded-2xl border-2 border-[#1B3A5C]/30 shadow-md overflow-hidden w-full"
      style={{
        fontFamily: '"Saysettha OT", "Noto Sans Lao", "Phetsarath OT", "Leelawadee UI", sans-serif',
        lineHeight: 1.55,
      }}
    >
      {/* Navy Shop Header */}
      <div className="bg-[#1B3A5C] text-white px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[25px] font-bold leading-snug break-words">{shop.name}</h2>
            {shop.phone && (
              <p className="text-[16px] text-white/95 font-semibold mt-0.5 tabular">
                ໂທ: {shop.phone}
              </p>
            )}
            {shop.address && (
              <p className="text-[15px] text-white/90 mt-0.5 leading-snug">{shop.address}</p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="inline-block px-3.5 py-1 rounded-lg bg-[#C84B14] text-white text-[15px] font-bold">
              ໃບບິນຮັບເງິນ
            </div>
            <div className="text-[15px] text-white/95 font-bold mt-1.5 tabular">
              {receipt.bill_no}
            </div>
          </div>
        </div>
      </div>

      {/* Meta & Payment Stamp */}
      <div className="px-5 py-3.5 bg-[#FAF9F6] border-b-2 border-[#E5E0D5] flex items-center justify-between gap-3">
        <div className="text-[16px] space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span>
              <span className="text-[#525B66] font-semibold">ວັນທີ: </span>
              <span className="font-bold text-[#1A1C1E] tabular">
                {formatLaoDate(receipt.bill_date)}
              </span>
            </span>
            <span>
              <span className="text-[#525B66] font-semibold">ເວລາ: </span>
              <span className="font-bold text-[#1A1C1E] tabular">
                {formatLaoTime(receipt.created_at)}
              </span>
            </span>
          </div>
          {hasCustomer && (
            <>
              {receipt.customer_name.trim() && (
                <div>
                  <span className="text-[#525B66] font-semibold">ລູກຄ້າ: </span>
                  <span className="font-bold text-[#1A1C1E]">{receipt.customer_name}</span>
                </div>
              )}
              {receipt.customer_phone.trim() && (
                <div>
                  <span className="text-[#525B66] font-semibold">ເບີໂທ: </span>
                  <span className="font-semibold text-[#1A1C1E] tabular">
                    {receipt.customer_phone}
                  </span>
                </div>
              )}
              {receipt.customer_location.trim() && (
                <div>
                  <span className="text-[#525B66] font-semibold">ບ່ອນສົ່ງ: </span>
                  <span className="font-semibold text-[#1A1C1E]">{receipt.customer_location}</span>
                </div>
              )}
            </>
          )}
        </div>

        <div
          className={`stamp-badge px-4 py-1.5 rounded-xl font-bold text-[17px] shrink-0 text-center leading-tight ${stamp.style}`}
        >
          {stamp.text}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="px-5 py-4">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[#1B3A5C]/25 text-[#525B66] text-[15px] font-bold">
              <th className="text-left pb-2 pr-2">ລາຍການວັດສະດຸ</th>
              <th className="text-center pb-2 px-1 w-[86px]">ຈຳນວນ</th>
              <th className="text-right pb-2 pl-2 w-[120px]">ລວມ ({unitLabel})</th>
            </tr>
          </thead>
          <tbody>
            {receipt.items.map((item, idx) => (
              <tr
                key={`${item.item_name}-${idx}`}
                className="border-b border-[#EFECE4] last:border-b-0 align-top"
              >
                <td className="py-3 pr-2">
                  <div className="text-[17px] font-bold text-[#1A1C1E] leading-snug">
                    {idx + 1}. {item.item_name}
                  </div>
                  <div className="text-[15px] text-[#525B66] tabular mt-0.5">
                    @ {formatNumber(item.unit_price)} {unitLabel} / {item.unit}
                  </div>
                </td>
                <td className="py-3 px-1 text-center text-[17px] font-bold text-[#1A1C1E] tabular whitespace-nowrap">
                  {formatQty(item.quantity)} {item.unit}
                </td>
                <td className="py-3 pl-2 text-right text-[17px] font-bold text-[#1A1C1E] tabular whitespace-nowrap">
                  {formatNumber(item.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals Block */}
        <div className="mt-3 pt-3 border-t-2 border-[#1B3A5C]/25 space-y-2">
          {(receipt.delivery_fee > 0 || receipt.discount > 0) && (
            <div className="flex items-center justify-between text-[17px]">
              <span className="text-[#525B66] font-semibold">ລວມຄ່າສິນຄ້າ</span>
              <span className="font-bold text-[#1A1C1E] tabular">
                {formatNumber(receipt.subtotal)} {unitLabel}
              </span>
            </div>
          )}

          {receipt.delivery_fee > 0 && (
            <div className="flex items-center justify-between text-[17px]">
              <span className="text-[#525B66] font-semibold">ຄ່າຂົນສົ່ງ</span>
              <span className="font-bold text-[#1A1C1E] tabular">
                +{formatNumber(receipt.delivery_fee)} {unitLabel}
              </span>
            </div>
          )}

          {receipt.discount > 0 && (
            <div className="flex items-center justify-between text-[17px] text-[#157A45]">
              <span className="font-semibold">ສ່ວນຫຼຸດ</span>
              <span className="font-bold tabular">
                -{formatNumber(receipt.discount)} {unitLabel}
              </span>
            </div>
          )}

          <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[#E5E0D5]">
            <span className="text-[20px] font-bold text-[#1A1C1E]">ລວມທັງໝົດ</span>
            <span className="text-[30px] font-bold text-[#1B3A5C] tabular leading-tight">
              {formatNumber(receipt.total_amount)} {unitLabel}
            </span>
          </div>

          {showLakLine && (
            <div className="flex items-center justify-between text-[16px] text-[#525B66] font-semibold tabular">
              <span>ຄິດເປັນເງິນກີບ (1 ບາດ = {formatNumber(receipt.exchange_rate)} ກີບ)</span>
              <span className="text-[#1A1C1E] font-bold">≈ {formatNumber(totalLak)} ກີບ</span>
            </div>
          )}

          {/* Partial Deposit Breakdown Box */}
          {receipt.payment_status === 'partial' && (
            <div className="mt-3 p-4 rounded-xl bg-[#FEF3DC] border-2 border-[#D98200]/45 space-y-1.5">
              <div className="flex items-center justify-between text-[17px] font-bold text-[#157A45]">
                <span>ຈ່າຍມັດຈຳແລ້ວ</span>
                <span className="tabular">
                  {formatNumber(receipt.paid_amount)} {unitLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-[21px] font-bold text-[#C1272D]">
                <span>ຍອດຄ້າງຈ່າຍ</span>
                <span className="tabular">
                  {formatNumber(receipt.remaining_amount)} {unitLabel}
                </span>
              </div>
              {showLakLine && (
                <div className="text-right text-[15px] font-semibold text-[#9A5800] tabular">
                  (ຍອດຄ້າງ ≈ {formatNumber(remainingLak)} ກີບ)
                </div>
              )}
            </div>
          )}
        </div>

        {/* Optional Notes */}
        {receipt.notes.trim() && (
          <div className="mt-3 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E0D5] text-[16px]">
            <span className="font-bold text-[#525B66]">ໝາຍເຫດ: </span>
            <span className="text-[#1A1C1E] font-semibold">{receipt.notes}</span>
          </div>
        )}

        {/* Optional Bank QR Section (THB = Red, LAK = Blue; LAK bill shows LAK QR only) */}
        {shouldRenderQr && (
          <div className="mt-4 pt-4 border-t-2 border-dashed border-[#CBD5E1] space-y-3">
            <div className="text-[16px] font-bold text-[#1B3A5C] text-center">
              ສະແກນ QR ເພື່ອໂອນເງິນ
            </div>
            {showThbQr && showLakQr ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#FFF5F5] border-2 border-[#C1272D]/50 flex flex-col items-center text-center gap-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#C1272D] text-white text-[14px] font-bold">
                    ບັນຊີເງິນບາດ (THB)
                  </span>
                  <img
                    src={shop.qr_image_data}
                    alt="QR ບັນຊີເງິນບາດ"
                    className="w-full max-w-[170px] aspect-square object-contain bg-white rounded-xl border-2 border-[#C1272D] p-1.5"
                  />
                  <div className="text-[14px] text-[#C1272D] font-bold break-words leading-snug">
                    {shop.qr_label || 'ບັນຊີເງິນບາດ'}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EFF6FF] border-2 border-[#1D4ED8]/50 flex flex-col items-center text-center gap-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#1D4ED8] text-white text-[14px] font-bold">
                    ບັນຊີເງິນກີບ (LAK)
                  </span>
                  <img
                    src={shop.qr_lak_image_data}
                    alt="QR ບັນຊີເງິນກີບ"
                    className="w-full max-w-[170px] aspect-square object-contain bg-white rounded-xl border-2 border-[#1D4ED8] p-1.5"
                  />
                  <div className="text-[14px] text-[#1D4ED8] font-bold break-words leading-snug">
                    {shop.qr_lak_label || 'ບັນຊີເງິນກີບ'}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`p-4 rounded-2xl border-2 flex flex-col items-center text-center gap-2.5 ${
                  showThbQr
                    ? 'bg-[#FFF5F5] border-[#C1272D]/50'
                    : 'bg-[#EFF6FF] border-[#1D4ED8]/50'
                }`}
              >
                <div
                  className={`inline-block px-4 py-1 rounded-full text-white text-[15px] font-bold ${
                    showThbQr ? 'bg-[#C1272D]' : 'bg-[#1D4ED8]'
                  }`}
                >
                  {showThbQr ? 'ບັນຊີເງິນບາດ (THB)' : 'ບັນຊີເງິນກີບ (LAK)'}
                </div>
                <img
                  src={showThbQr ? shop.qr_image_data : shop.qr_lak_image_data}
                  alt="QR ບັນຊີທະນາຄານ"
                  className={`w-48 h-48 sm:w-52 sm:h-52 object-contain bg-white rounded-2xl border-2 p-1.5 ${
                    showThbQr ? 'border-[#C1272D]' : 'border-[#1D4ED8]'
                  }`}
                />
                <div
                  className={`text-[15px] font-bold break-words leading-snug ${
                    showThbQr ? 'text-[#C1272D]' : 'text-[#1D4ED8]'
                  }`}
                >
                  {showThbQr ? shop.qr_label || shop.name : shop.qr_lak_label || shop.name}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Polite Footer */}
        <div className="mt-4 pt-3 border-t border-[#EFECE4] text-center text-[15px] text-[#525B66] font-semibold">
          ຂອບໃຈລູກຄ້າທີ່ອຸດໜູນ {shop.name}
        </div>
      </div>
    </div>
  );
};
