import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus, Trash2 } from 'lucide-react';
import {
  calculateLineTotal,
  convertUnitPrice,
  currencyLabel,
  formatNumber,
} from '../lib/billing';
import type { Currency, DraftItem, Product } from '../types';

export interface ColumnGroup {
  key: string;
  title: string;
  ratePerMeterThb: number;
  variants: Product[];
  orderCount: number;
}

interface ColumnPickerCardProps {
  group: ColumnGroup;
  currency: Currency;
  exchangeRate: number;
  draftItems: DraftItem[];
  onAddProduct: (product: Product) => void;
  onUpdateItemQty: (localId: string, nextQty: number) => void;
  onAddCustomColumn: (name: string, priceInBillCurrency: number) => void;
}

function extractLengthLabel(productName: string): string {
  const m = productName.match(/ຍາວ\s*([0-9.,]+\s*ມ)/);
  if (m) return m[1].replace(/\s+/g, ' ');
  return productName;
}

export const ColumnPickerCard: React.FC<ColumnPickerCardProps> = ({
  group,
  currency,
  exchangeRate,
  draftItems,
  onAddProduct,
  onUpdateItemQty,
  onAddCustomColumn,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeProductId, setActiveProductId] = useState<string>(group.variants[0]?.id || '');
  const [customLength, setCustomLength] = useState('');

  const unitLabel = currencyLabel(currency);

  const selectedInGroup = useMemo(() => {
    const ids = new Set(group.variants.map((v) => v.id));
    return draftItems.filter((it) => it.product_id && ids.has(it.product_id));
  }, [group.variants, draftItems]);

  const activeProduct = useMemo(
    () => group.variants.find((v) => v.id === activeProductId) || group.variants[0],
    [group.variants, activeProductId]
  );

  const activeDraftItem = useMemo(
    () => (activeProduct ? draftItems.find((it) => it.product_id === activeProduct.id) : undefined),
    [activeProduct, draftItems]
  );

  const parsedCustomLen = parseFloat(customLength.replace(',', '.'));
  const customPriceThb =
    Number.isFinite(parsedCustomLen) && parsedCustomLen > 0
      ? Math.ceil((parsedCustomLen * group.ratePerMeterThb) / 10) * 10
      : 0;
  const customPriceDisplay = convertUnitPrice(customPriceThb, currency, exchangeRate);

  const handleSelectLength = (p: Product) => {
    setActiveProductId(p.id);
    const existing = draftItems.find((it) => it.product_id === p.id);
    if (!existing) {
      onAddProduct(p);
    }
  };

  const handleAddCustomLength = () => {
    if (!Number.isFinite(parsedCustomLen) || parsedCustomLen <= 0) return;
    const lenText = String(parsedCustomLen);
    const name = `${group.title} ຍາວ ${lenText} ມ`;
    onAddCustomColumn(name, customPriceDisplay);
    setCustomLength('');
  };

  const groupTotalQty = selectedInGroup.reduce((s, it) => s + it.quantity, 0);

  return (
    <div
      className={`rounded-2xl border-2 overflow-hidden transition ${
        selectedInGroup.length > 0
          ? 'bg-[#FFFBF7] border-[#C84B14] shadow-sm'
          : 'bg-white border-[#DDD6C8]'
      }`}
    >
      {/* Parent Column Size Header (Tap to Expand/Collapse) */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer active:bg-black/[0.02]"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-lg font-bold text-[#1A1C1E] leading-snug">
              🧱 {group.title}
            </span>
            {group.orderCount > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#A65E00] border border-[#D98200]/40 text-xs font-bold">
                ⭐ ຂາຍດີ ({group.orderCount})
              </span>
            )}
          </div>
          <div className="text-sm font-bold text-[#1B3A5C] tabular mt-0.5">
            {formatNumber(convertUnitPrice(group.ratePerMeterThb, currency, exchangeRate))}{' '}
            {unitLabel} / ແມັດ · ມີ {group.variants.length} ຄວາມຍາວ
          </div>
          {selectedInGroup.length > 0 && (
            <div className="text-xs font-bold text-[#C84B14] mt-1">
              ເລືອກແລ້ວ {selectedInGroup.length} ຂະໜາດ ({groupTotalQty} ຕົ້ນ)
            </div>
          )}
        </div>

        <span
          className={`shrink-0 px-3 py-2 rounded-xl font-bold text-sm inline-flex items-center gap-1 ${
            expanded ? 'bg-[#1B3A5C] text-white' : 'bg-[#EBF2FA] text-[#1B3A5C]'
          }`}
        >
          <span>{expanded ? 'ປິດ' : 'ເລືອກຄວາມຍາວ'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {/* Sub-selector: Length Buttons + Live Price & Quantity Stepper */}
      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t-2 border-[#EFECE4] space-y-3.5 bg-white/70">
          <div className="text-sm font-bold text-[#525B66]">
            ແຕະເລືອກຄວາມຍາວ (ລາຄາຕໍ່ຕົ້ນ):
          </div>

          <div className="grid grid-cols-3 gap-2">
            {group.variants.map((v) => {
              const inBill = draftItems.find((it) => it.product_id === v.id);
              const price = inBill
                ? inBill.unit_price
                : convertUnitPrice(v.price_thb, currency, exchangeRate);
              const isSelected = activeProduct?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectLength(v)}
                  className={`relative min-h-[62px] p-2 rounded-2xl border-2 text-center cursor-pointer transition active:scale-95 ${
                    inBill
                      ? isSelected
                        ? 'bg-[#C84B14] text-white border-[#9C380C] shadow'
                        : 'bg-[#FFF5EE] text-[#C84B14] border-[#C84B14]'
                      : isSelected
                        ? 'bg-[#EBF2FA] text-[#1B3A5C] border-[#1B3A5C]'
                        : 'bg-white text-[#1A1C1E] border-[#DDD6C8] hover:border-[#1B3A5C]/40'
                  }`}
                >
                  <div className="text-base font-bold leading-tight">
                    {extractLengthLabel(v.name)}
                  </div>
                  <div
                    className={`text-xs font-bold tabular mt-0.5 ${
                      inBill && isSelected ? 'text-amber-100' : 'opacity-85'
                    }`}
                  >
                    {formatNumber(price)} {unitLabel}
                  </div>
                  {inBill && (
                    <span
                      className={`absolute -top-2 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-bold flex items-center justify-center tabular shadow ${
                        isSelected
                          ? 'bg-[#1B3A5C] text-white'
                          : 'bg-[#C84B14] text-white'
                      }`}
                    >
                      ×{inBill.quantity}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Length Quantity Stepper */}
          {activeProduct && activeDraftItem && (
            <div className="p-3 rounded-2xl bg-[#FFFBF7] border-2 border-[#C84B14]/45 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#1A1C1E]">{activeProduct.name}</div>
                <div className="text-base font-bold text-[#C84B14] tabular shrink-0">
                  {formatNumber(
                    calculateLineTotal(activeDraftItem.quantity, activeDraftItem.unit_price)
                  )}{' '}
                  {unitLabel}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItemQty(activeDraftItem.localId, activeDraftItem.quantity - 1)
                  }
                  aria-label="ຫຼຸດຈຳນວນ"
                  className="w-13 h-13 rounded-2xl bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/30 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                >
                  {activeDraftItem.quantity <= 1 ? (
                    <Trash2 className="w-5 h-5" />
                  ) : (
                    <Minus className="w-6 h-6" strokeWidth={3} />
                  )}
                </button>
                <div className="flex-1 relative min-w-0">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={activeDraftItem.quantity}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) onUpdateItemQty(activeDraftItem.localId, v);
                    }}
                    className="w-full h-13 px-3 text-center text-2xl font-bold tabular rounded-2xl border-2 border-[#CBD5E1] bg-white text-[#1A1C1E]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#525B66] pointer-events-none">
                    ຕົ້ນ
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItemQty(activeDraftItem.localId, activeDraftItem.quantity + 1)
                  }
                  aria-label="ເພີ່ມຈຳນວນ"
                  className="w-13 h-13 rounded-2xl bg-[#E7F6EE] text-[#157A45] border-2 border-[#157A45]/35 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                >
                  <Plus className="w-6 h-6" strokeWidth={3} />
                </button>
              </div>
            </div>
          )}

          {/* Custom Length Calculator (auto calculates price from per-meter rate!) */}
          <div className="p-3 rounded-2xl bg-[#FAF9F6] border border-[#DDD6C8] space-y-2">
            <div className="text-xs font-bold text-[#525B66]">
              📏 ພິມຄວາມຍາວອື່ນ (ຄິດໄລ່ລາຄາອັດຕະໂນມັດ):
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={customLength}
                  onChange={(e) => setCustomLength(e.target.value)}
                  placeholder="ເຊັ່ນ 2.8"
                  className="w-full min-h-[46px] pl-3 pr-12 rounded-xl border-2 border-[#CBD5E1] bg-white text-base font-bold tabular"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#525B66]">
                  ແມັດ
                </span>
              </div>
              <button
                type="button"
                disabled={customPriceThb <= 0}
                onClick={handleAddCustomLength}
                className="min-h-[46px] px-4 rounded-xl bg-[#1B3A5C] text-white font-bold text-sm shrink-0 cursor-pointer disabled:opacity-40"
              >
                {customPriceThb > 0
                  ? `+ ເພີ່ມ (${formatNumber(customPriceDisplay)} ${unitLabel})`
                  : '+ ເພີ່ມ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
