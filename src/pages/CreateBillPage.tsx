import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Minus,
  Plus,
  Printer,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateBillTotals,
  calculateLineTotal,
  convertUnitPrice,
  currencyLabel,
  formatMoney,
  formatNumber,
  formatQty,
  getOrderCountForProduct,
  getProductPopularityMap,
} from '../lib/billing';
import { downloadBillImage, renderBillToBlob, shareBillImage } from '../lib/exportBill';
import { uploadBillImageToGDrive, type GDriveUploadResult } from '../lib/gdrive';
import { saveBillWithItems } from '../lib/api';
import { BillReceiptCard } from '../components/BillReceiptCard';
import { ColumnPickerCard, type ColumnGroup } from '../components/ColumnPickerCard';
import {
  COMMON_UNITS,
  PRODUCT_CATEGORIES,
  type BillWithItems,
  type Currency,
  type DraftBill,
  type DraftItem,
  type PaymentStatus,
  type Product,
  type Shop,
} from '../types';

interface CreateBillPageProps {
  shop: Shop;
  products: Product[];
  bills: BillWithItems[];
  draft: DraftBill;
  initialStep?: 1 | 2 | 3;
  onChangeDraft: (next: DraftBill) => void;
  onBillSaved: (saved: BillWithItems) => void;
  onStartFreshBill: () => void;
  onExitHome: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const CreateBillPage: React.FC<CreateBillPageProps> = ({
  shop,
  products,
  bills,
  draft,
  initialStep = 1,
  onChangeDraft,
  onBillSaved,
  onStartFreshBill,
  onExitHome,
  onToast,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [category, setCategory] = useState<string>('ທັງໝົດ');
  const [search, setSearch] = useState('');
  const [showSelectedPreview, setShowSelectedPreview] = useState(true);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('ອັນ');
  const [customQty, setCustomQty] = useState('1');
  const [customPrice, setCustomPrice] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [driveUploading, setDriveUploading] = useState(false);
  const [driveResult, setDriveResult] = useState<GDriveUploadResult | null>(null);
  const [driveError, setDriveError] = useState('');
  const lastSavedSigRef = useRef<string>('');
  const lastDriveSigRef = useRef<string>('');
  const receiptRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  const popularity = useMemo(() => getProductPopularityMap(bills), [bills]);

  const sortedProducts = useMemo(
    () =>
      [...products].sort((a, b) => {
        const diff =
          getOrderCountForProduct(b, popularity) - getOrderCountForProduct(a, popularity);
        if (diff !== 0) return diff;
        return a.sort_order - b.sort_order;
      }),
    [products, popularity]
  );

  const hasPopularItems = useMemo(
    () => sortedProducts.some((p) => getOrderCountForProduct(p, popularity) > 0),
    [sortedProducts, popularity]
  );

  const isColumnProduct = (p: Product) => p.category.startsWith('ເສົາ');

  const columnGroups = useMemo<ColumnGroup[]>(() => {
    const map = new Map<string, { title: string; variants: Product[]; orderCount: number }>();
    for (const p of products) {
      if (!isColumnProduct(p)) continue;
      let key = p.category;
      let title = p.category;
      if (p.category === 'ເສົາ 18×18') {
        if (p.name.includes('F12')) {
          key = 'ເສົາ 18×18 (F12)';
          title = 'ເສົາ 18×18 (F12)';
        } else if (p.name.includes('F10')) {
          key = 'ເສົາ 18×18 (F10)';
          title = 'ເສົາ 18×18 (F10)';
        }
      }
      const entry = map.get(key) || { title, variants: [], orderCount: 0 };
      entry.variants.push(p);
      entry.orderCount += getOrderCountForProduct(p, popularity);
      map.set(key, entry);
    }

    return Array.from(map.entries())
      .map(([key, g]) => {
        const sortedVariants = [...g.variants].sort((a, b) => a.sort_order - b.sort_order);
        // Derive per-meter rate from 5m variant (or highest variant / 5)
        const v5 = sortedVariants.find((v) => v.name.includes('5 ມ'));
        const ratePerMeterThb = v5
          ? Math.round((v5.price_thb / 5) * 100) / 100
          : key.includes('13')
            ? 180
            : key.includes('15')
              ? 250
              : key.includes('F12')
                ? 320
                : 300;
        return {
          key,
          title: g.title,
          ratePerMeterThb,
          variants: sortedVariants,
          orderCount: g.orderCount,
        };
      })
      .sort((a, b) => b.orderCount - a.orderCount);
  }, [products, popularity]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    if (columnGroups.length > 0) set.add('ເສົາປູນ');
    for (const c of PRODUCT_CATEGORIES) {
      if (!c.startsWith('ເສົາ')) set.add(c);
    }
    for (const p of products) {
      if (p.category?.trim() && !isColumnProduct(p)) set.add(p.category.trim());
    }
    const base = hasPopularItems ? ['ທັງໝົດ', '⭐ ຂາຍດີ'] : ['ທັງໝົດ'];
    return [...base, ...Array.from(set)];
  }, [products, hasPopularItems, columnGroups.length]);

  const visibleColumnGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return columnGroups.filter((g) => {
      if (category === '⭐ ຂາຍດີ' && g.orderCount === 0) return false;
      if (category !== 'ທັງໝົດ' && category !== '⭐ ຂາຍດີ' && category !== 'ເສົາປູນ') return false;
      if (
        q &&
        !g.title.toLowerCase().includes(q) &&
        !g.variants.some((v) => v.name.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [columnGroups, category, search]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedProducts.filter((p) => {
      if (isColumnProduct(p)) return false; // Columns are shown in grouped ColumnPickerCard
      if (category === 'ເສົາປູນ') return false;
      if (category === '⭐ ຂາຍດີ' && getOrderCountForProduct(p, popularity) === 0) return false;
      if (category !== 'ທັງໝົດ' && category !== '⭐ ຂາຍດີ' && p.category !== category) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sortedProducts, category, search, popularity]);

  const customDraftItems = useMemo(
    () => draft.items.filter((it) => !it.product_id),
    [draft.items]
  );

  const totals = useMemo(
    () =>
      calculateBillTotals({
        items: draft.items,
        deliveryFee: draft.delivery_fee,
        discount: draft.discount,
        paymentStatus: draft.payment_status,
        paidAmountInput: draft.paid_amount,
        currency: draft.currency,
        exchangeRate: draft.exchange_rate,
      }),
    [draft]
  );

  const unitLabel = currencyLabel(draft.currency);

  const draftSignature = useMemo(() => JSON.stringify(draft), [draft]);

  // Auto-save to Supabase Cloud when entering Step 3
  const performSave = async (force = false): Promise<BillWithItems | null> => {
    if (draft.items.length === 0) return null;
    if (!force && lastSavedSigRef.current === draftSignature && draft.id) {
      return null;
    }
    setSaving(true);
    setSaveError('');
    try {
      const saved = await saveBillWithItems(shop.id, draft, {
        subtotal: totals.subtotal,
        deliveryFee: totals.deliveryFee,
        discount: totals.discount,
        totalAmount: totals.totalAmount,
        paidAmount: totals.paidAmount,
        remainingAmount: totals.remainingAmount,
      });
      const updatedDraft: DraftBill = {
        ...draft,
        id: saved.id,
        created_at: saved.created_at,
        bill_no: saved.bill_no,
      };
      lastSavedSigRef.current = JSON.stringify(updatedDraft);
      onChangeDraft(updatedDraft);
      onBillSaved(saved);
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ບັນທຶກບິນບໍ່ສຳເລັດ';
      setSaveError(msg);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const uploadCurrentBillToDrive = async (manual = false) => {
    if (!shop.gdrive_webhook_url?.trim()) {
      if (manual) onToast('ກະລຸນາໃສ່ລິ້ງ Google Drive ໃນໜ້າ "ຕັ້ງຄ່າ" ກ່ອນ', 'error');
      return;
    }
    if (!receiptRef.current) return;
    setDriveUploading(true);
    setDriveError('');
    try {
      const pngBlob = await renderBillToBlob(receiptRef.current);
      const res = await uploadBillImageToGDrive({
        webhookUrl: shop.gdrive_webhook_url,
        secret: shop.gdrive_secret,
        rootFolder: shop.gdrive_root_folder,
        billNo: draft.bill_no,
        billDate: draft.bill_date,
        customerName: draft.customer_name,
        paymentStatus: draft.payment_status,
        pngBlob,
      });
      lastDriveSigRef.current = draftSignature;
      setDriveResult(res);
      if (manual) {
        onToast(`ບັນທຶກຮູບລົງ Google Drive (${res.folderPath}) ແລ້ວ!`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ອັບໂຫຼດຂຶ້ນ Google Drive ບໍ່ສຳເລັດ';
      setDriveError(msg);
      if (manual) onToast(msg, 'error');
    } finally {
      setDriveUploading(false);
    }
  };

  useEffect(() => {
    if (step === 3 && draft.items.length > 0 && lastSavedSigRef.current !== draftSignature) {
      void performSave(false).then((saved) => {
        if (
          saved &&
          shop.gdrive_webhook_url?.trim() &&
          shop.gdrive_auto_upload &&
          lastDriveSigRef.current !== draftSignature
        ) {
          // Wait one frame so receipt DOM is painted before snapshot
          window.setTimeout(() => {
            void uploadCurrentBillToDrive(false);
          }, 250);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const findDraftItemByProduct = (productId: string) =>
    draft.items.find((i) => i.product_id === productId);

  const addProduct = (product: Product) => {
    const existing = findDraftItemByProduct(product.id);
    if (existing) {
      onChangeDraft({
        ...draft,
        items: draft.items.map((it) =>
          it.localId === existing.localId ? { ...it, quantity: it.quantity + 1 } : it
        ),
      });
      return;
    }
    const price = convertUnitPrice(product.price_thb, draft.currency, draft.exchange_rate);
    const newItem: DraftItem = {
      localId: `p-${product.id}-${Date.now()}`,
      product_id: product.id,
      item_name: product.name,
      unit: product.unit,
      quantity: 1,
      unit_price: price,
      base_price_thb: product.price_thb,
    };
    onChangeDraft({ ...draft, items: [...draft.items, newItem] });
  };

  const updateItemQty = (localId: string, nextQty: number) => {
    if (nextQty <= 0) {
      onChangeDraft({
        ...draft,
        items: draft.items.filter((it) => it.localId !== localId),
      });
      if (editingPriceId === localId) setEditingPriceId(null);
      return;
    }
    onChangeDraft({
      ...draft,
      items: draft.items.map((it) =>
        it.localId === localId ? { ...it, quantity: Math.round(nextQty * 100) / 100 } : it
      ),
    });
  };

  const updateItemPrice = (localId: string, price: number) => {
    const safePrice = Math.max(0, Number.isFinite(price) ? price : 0);
    onChangeDraft({
      ...draft,
      items: draft.items.map((it) =>
        it.localId === localId ? { ...it, unit_price: safePrice } : it
      ),
    });
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const qty = parseFloat(customQty);
    const price = parseFloat(customPrice);
    if (!name || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
      onToast('ກະລຸນາໃສ່ຊື່ສິນຄ້າ, ຈຳນວນ ແລະ ລາຄາໃຫ້ຖືກຕ້ອງ', 'error');
      return;
    }
    const newItem: DraftItem = {
      localId: `c-${Date.now()}`,
      product_id: null,
      item_name: name,
      unit: customUnit.trim() || 'ອັນ',
      quantity: qty,
      unit_price: price,
    };
    onChangeDraft({ ...draft, items: [...draft.items, newItem] });
    setCustomName('');
    setCustomUnit('ອັນ');
    setCustomQty('1');
    setCustomPrice('');
    setShowCustomModal(false);
    onToast(`ເພີ່ມ "${name}" ໃສ່ບິນແລ້ວ`, 'success');
  };

  const handleSwitchCurrency = (target: Currency) => {
    if (target === draft.currency) return;
    const rate = draft.exchange_rate || shop.exchange_rate_thb_to_lak || 660;
    const convertedItems = draft.items.map((it) => {
      if (it.base_price_thb !== undefined) {
        return {
          ...it,
          unit_price: convertUnitPrice(it.base_price_thb, target, rate),
        };
      }
      const nextPrice =
        target === 'LAK'
          ? Math.round((it.unit_price * rate) / 1000) * 1000
          : Math.round((it.unit_price / rate) * 100) / 100;
      return { ...it, unit_price: nextPrice };
    });
    const convertAmount = (amt: number) =>
      target === 'LAK'
        ? Math.round((amt * rate) / 1000) * 1000
        : Math.round((amt / rate) * 100) / 100;

    onChangeDraft({
      ...draft,
      currency: target,
      show_lak_conversion: target === 'THB' ? draft.show_lak_conversion : false,
      items: convertedItems,
      delivery_fee: draft.delivery_fee > 0 ? convertAmount(draft.delivery_fee) : 0,
      discount: draft.discount > 0 ? convertAmount(draft.discount) : 0,
      paid_amount: draft.paid_amount > 0 ? convertAmount(draft.paid_amount) : 0,
    });
  };

  const handleSetPaymentStatus = (st: PaymentStatus) => {
    onChangeDraft({
      ...draft,
      payment_status: st,
      paid_amount:
        st === 'partial' && draft.paid_amount <= 0
          ? Math.round(totals.totalAmount / 2)
          : draft.paid_amount,
    });
  };

  const handleShare = async () => {
    if (!receiptRef.current) return;
    setExporting(true);
    try {
      await performSave(false);
      const outcome = await shareBillImage(receiptRef.current, draft.bill_no, shop.name);
      if (outcome === 'shared') {
        onToast('ສົ່ງຮູບໃບບິນ ແລະ ບັນທຶກແລ້ວ!', 'success');
      } else if (outcome === 'downloaded') {
        onToast('ບັນທຶກຮູບບິນລົງເຄື່ອງແລ້ວ — ນຳໄປສົ່ງ WhatsApp / Messenger ໄດ້ເລີຍ!', 'success');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ສ້າງຮູບບິນບໍ່ສຳເລັດ', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDownload = async () => {
    if (!receiptRef.current) return;
    setExporting(true);
    try {
      await performSave(false);
      await downloadBillImage(receiptRef.current, draft.bill_no);
      onToast('ບັນທຶກຮູບບິນລົງມືຖືແລ້ວ!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ບັນທຶກຮູບບໍ່ສຳເລັດ', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    await performSave(false);
    window.print();
  };

  const handleBack = () => {
    if (step === 1) onExitHome();
    else if (step === 2) setStep(1);
    else setStep(2);
  };

  const stepTitles: Record<1 | 2 | 3, string> = {
    1: 'ເລືອກວັດສະດຸ ແລະ ຈຳນວນ',
    2: 'ລູກຄ້າ & ສະຖານະການຈ່າຍເງິນ',
    3: 'ໃບບິນພ້ອມສົ່ງໃຫ້ລູກຄ້າ',
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] pb-40">
      {/* Top Progress Header */}
      <header className="no-print sticky top-0 z-30 bg-[#1B3A5C] text-white px-4 pt-3 pb-3.5 shadow-md">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center gap-1.5 text-base font-bold cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{step === 1 ? 'ໜ້າຫຼັກ' : 'ກັບຄືນ'}</span>
            </button>
            <div className="text-sm font-bold bg-white/15 px-3 py-1.5 rounded-xl">
              ຂັ້ນຕອນ {step} / 3
            </div>
          </div>
          <h1 className="text-xl font-bold mt-2 leading-snug">{stepTitles[step]}</h1>
          <div className="grid grid-cols-3 gap-1.5 mt-2">
            <div className={`h-2 rounded-full ${step >= 1 ? 'bg-[#F59E0B]' : 'bg-white/25'}`} />
            <div className={`h-2 rounded-full ${step >= 2 ? 'bg-[#F59E0B]' : 'bg-white/25'}`} />
            <div className={`h-2 rounded-full ${step >= 3 ? 'bg-[#F59E0B]' : 'bg-white/25'}`} />
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-2.5 sm:px-4 pt-4">
        {/* ================= STEP 1: PICK MATERIALS ================= */}
        {step === 1 && (
          <div className="space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="w-5 h-5 text-[#525B66] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ຄົ້ນຫາສິນຄ້າ ເຊັ່ນ ເສົາປູນ, ຊີມັງ..."
                className="w-full min-h-[54px] pl-12 pr-11 rounded-2xl border-2 border-[#CBD5E1] bg-white text-lg font-semibold text-[#1A1C1E]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="ລ້າງຄຳຄົ້ນຫາ"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5 text-[#525B66]" />
                </button>
              )}
            </div>

            {/* Live Selected Items Preview Box */}
            {draft.items.length > 0 && (
              <div className="bg-[#FFFBF7] rounded-2xl border-2 border-[#C84B14] shadow-sm overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSelectedPreview((v) => !v)}
                  className="w-full px-4 py-3 bg-[#C84B14] text-white flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-base font-bold">
                    🧾 ລາຍການທີ່ເລືອກແລ້ວ ({draft.items.length} ລາຍການ)
                  </span>
                  <span className="text-sm font-bold bg-white/20 px-2.5 py-0.5 rounded-lg tabular">
                    {formatMoney(totals.subtotal, draft.currency)}{' '}
                    {showSelectedPreview ? '▲' : '▼'}
                  </span>
                </button>
                {showSelectedPreview && (
                  <div className="p-3 divide-y divide-[#F3E5D8]">
                    {draft.items.map((it, idx) => (
                      <div
                        key={it.localId}
                        className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1A1C1E] leading-snug">
                            {idx + 1}. {it.item_name}
                          </div>
                          <div className="text-xs font-semibold text-[#525B66] tabular">
                            {formatQty(it.quantity)} {it.unit} × {formatNumber(it.unit_price)}{' '}
                            {unitLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-bold text-[#C84B14] tabular">
                            {formatNumber(calculateLineTotal(it.quantity, it.unit_price))}{' '}
                            {unitLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItemQty(it.localId, 0)}
                            aria-label={`ລຶບ ${it.item_name}`}
                            className="w-8 h-8 rounded-lg bg-[#FDECEE] text-[#C1272D] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Category Buttons */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 min-h-[48px] px-4 rounded-2xl text-base font-bold border-2 cursor-pointer transition ${
                    category === cat
                      ? 'bg-[#1B3A5C] text-white border-[#1B3A5C] shadow-sm'
                      : 'bg-white text-[#1A1C1E] border-[#DDD6C8]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Selected Custom Items (one-off) */}
            {customDraftItems.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-base font-bold text-[#1B3A5C]">ລາຍການທີ່ພິມເພີ່ມເອງ</h2>
                {customDraftItems.map((it) => (
                  <div
                    key={it.localId}
                    className="bg-[#FFFBF7] rounded-2xl p-4 border-2 border-[#C84B14] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-lg font-bold text-[#1A1C1E]">{it.item_name}</div>
                        <div className="text-sm font-bold text-[#1B3A5C] tabular">
                          {formatNumber(it.unit_price)} {unitLabel} / {it.unit}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs text-[#525B66] font-semibold">ລວມ</div>
                        <div className="text-lg font-bold text-[#C84B14] tabular">
                          {formatNumber(calculateLineTotal(it.quantity, it.unit_price))} {unitLabel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateItemQty(it.localId, it.quantity - 1)}
                        className="w-14 h-14 rounded-2xl bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/30 flex items-center justify-center cursor-pointer active:scale-95"
                        aria-label="ຫຼຸດຈຳນວນ"
                      >
                        {it.quantity <= 1 ? (
                          <Trash2 className="w-6 h-6" />
                        ) : (
                          <Minus className="w-7 h-7" strokeWidth={3} />
                        )}
                      </button>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={it.quantity}
                        onChange={(e) =>
                          updateItemQty(it.localId, parseFloat(e.target.value) || 0)
                        }
                        className="flex-1 min-w-0 h-14 text-center text-2xl font-bold tabular rounded-2xl border-2 border-[#CBD5E1] bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => updateItemQty(it.localId, it.quantity + 1)}
                        className="w-14 h-14 rounded-2xl bg-[#E7F6EE] text-[#157A45] border-2 border-[#157A45]/35 flex items-center justify-center cursor-pointer active:scale-95"
                        aria-label="ເພີ່ມຈຳນວນ"
                      >
                        <Plus className="w-7 h-7" strokeWidth={3} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Grouped Column Size Sub-Selector Cards */}
            {visibleColumnGroups.length > 0 && (
              <div className="space-y-3">
                {visibleColumnGroups.map((group) => (
                  <ColumnPickerCard
                    key={group.key}
                    group={group}
                    currency={draft.currency}
                    exchangeRate={draft.exchange_rate}
                    draftItems={draft.items}
                    onAddProduct={addProduct}
                    onUpdateItemQty={updateItemQty}
                    onAddCustomColumn={(name, priceInBillCurrency) => {
                      const existing = draft.items.find(
                        (it) => !it.product_id && it.item_name === name
                      );
                      if (existing) {
                        updateItemQty(existing.localId, existing.quantity + 1);
                      } else {
                        const newItem: DraftItem = {
                          localId: `col-${Date.now()}`,
                          product_id: null,
                          item_name: name,
                          unit: 'ຕົ້ນ',
                          quantity: 1,
                          unit_price: priceInBillCurrency,
                        };
                        onChangeDraft({ ...draft, items: [...draft.items, newItem] });
                      }
                      onToast(`ເພີ່ມ "${name}" ໃສ່ບິນແລ້ວ`, 'success');
                    }}
                  />
                ))}
              </div>
            )}

            {/* Catalog Products List */}
            <div className="space-y-3">
              {filteredProducts.length === 0 && visibleColumnGroups.length === 0 ? (
                <div className="bg-white rounded-2xl p-6 text-center border-2 border-dashed border-[#DDD6C8] text-[#525B66] font-bold">
                  ບໍ່ພົບສິນຄ້າທີ່ຄົ້ນຫາ
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const inCart = findDraftItemByProduct(p.id);
                  const displayPrice = inCart
                    ? inCart.unit_price
                    : convertUnitPrice(p.price_thb, draft.currency, draft.exchange_rate);
                  const lineTotal = inCart ? calculateLineTotal(inCart.quantity, inCart.unit_price) : 0;
                  const isEditingPrice = inCart && editingPriceId === inCart.localId;
                  const orderCount = getOrderCountForProduct(p, popularity);

                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl p-4 border-2 transition ${
                        inCart
                          ? 'bg-[#FFFBF7] border-[#C84B14] shadow-sm'
                          : 'bg-white border-[#DDD6C8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-lg font-bold text-[#1A1C1E] leading-snug">
                              {p.name}
                            </span>
                            {orderCount > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#A65E00] border border-[#D98200]/40 text-xs font-bold whitespace-nowrap">
                                ⭐ ຂາຍດີ ({orderCount})
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="text-base font-bold text-[#1B3A5C] tabular">
                              {formatNumber(displayPrice)} {unitLabel} / {p.unit}
                            </span>
                            {inCart && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingPriceId(isEditingPrice ? null : inCart.localId)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#EBF2FA] text-[#1B3A5C] text-xs font-bold cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>ແກ້ລາຄາ</span>
                              </button>
                            )}
                          </div>
                        </div>
                        {inCart && (
                          <div className="text-right shrink-0">
                            <div className="text-xs font-semibold text-[#525B66]">ເປັນເງິນ</div>
                            <div className="text-lg font-bold text-[#C84B14] tabular">
                              {formatNumber(lineTotal)} {unitLabel}
                            </div>
                          </div>
                        )}
                      </div>

                      {isEditingPrice && inCart && (
                        <div className="mt-3 p-3 rounded-xl bg-white border-2 border-[#1B3A5C]/30 flex items-center gap-2">
                          <label className="text-sm font-bold text-[#1B3A5C] shrink-0">
                            ລາຄາໃໝ່ ({unitLabel}):
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={inCart.unit_price}
                            onChange={(e) =>
                              updateItemPrice(inCart.localId, parseFloat(e.target.value) || 0)
                            }
                            className="flex-1 min-w-0 min-h-[46px] px-3 rounded-xl border-2 border-[#CBD5E1] text-lg font-bold tabular"
                          />
                          <button
                            type="button"
                            onClick={() => setEditingPriceId(null)}
                            className="min-h-[46px] px-4 rounded-xl bg-[#1B3A5C] text-white font-bold cursor-pointer"
                          >
                            ຕົກລົງ
                          </button>
                        </div>
                      )}

                      <div className="mt-3">
                        {!inCart ? (
                          <button
                            type="button"
                            onClick={() => addProduct(p)}
                            className="w-full min-h-[54px] rounded-2xl bg-[#EBF2FA] hover:bg-[#DCE8F6] text-[#1B3A5C] font-bold text-lg border-2 border-[#1B3A5C]/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                          >
                            <Plus className="w-6 h-6" strokeWidth={2.8} />
                            <span>ເພີ່ມໃສ່ບິນ</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateItemQty(inCart.localId, inCart.quantity - 1)}
                              aria-label="ຫຼຸດຈຳນວນ"
                              className="w-14 h-14 rounded-2xl bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/30 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                            >
                              {inCart.quantity <= 1 ? (
                                <Trash2 className="w-6 h-6" />
                              ) : (
                                <Minus className="w-7 h-7" strokeWidth={3} />
                              )}
                            </button>
                            <div className="flex-1 relative min-w-0">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={inCart.quantity}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (raw === '') return;
                                  const v = parseFloat(raw);
                                  if (Number.isFinite(v)) updateItemQty(inCart.localId, v);
                                }}
                                aria-label={`ຈຳນວນ ${p.name}`}
                                className="w-full h-14 px-3 text-center text-2xl font-bold tabular rounded-2xl border-2 border-[#CBD5E1] bg-white text-[#1A1C1E]"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#525B66] pointer-events-none">
                                {p.unit}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => updateItemQty(inCart.localId, inCart.quantity + 1)}
                              aria-label="ເພີ່ມຈຳນວນ"
                              className="w-14 h-14 rounded-2xl bg-[#E7F6EE] text-[#157A45] border-2 border-[#157A45]/35 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                            >
                              <Plus className="w-7 h-7" strokeWidth={3} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Add Custom Item Button */}
            <button
              type="button"
              onClick={() => setShowCustomModal(true)}
              className="w-full min-h-[58px] rounded-2xl border-2 border-dashed border-[#1B3A5C]/55 bg-white hover:bg-[#EBF2FA] text-[#1B3A5C] font-bold text-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-6 h-6" />
              <span>ພິມລາຍການສິນຄ້າອື່ນເອງ</span>
            </button>
          </div>
        )}

        {/* ================= STEP 2: DETAILS & PAYMENT ================= */}
        {step === 2 && (
          <div className="space-y-4">
            {/* Compact Chosen Items Recap */}
            <div className="bg-white rounded-2xl p-4 border-2 border-[#DDD6C8] space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#1B3A5C]">
                  ລາຍການທີ່ເລືອກ ({draft.items.length} ລາຍການ)
                </h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm font-bold text-[#C84B14] underline cursor-pointer"
                >
                  + ເພີ່ມ/ແກ້ລາຍການ
                </button>
              </div>
              <div className="divide-y divide-[#EFECE4] text-sm">
                {draft.items.map((it) => (
                  <div key={it.localId} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1A1C1E] truncate">
                      {it.item_name} × {formatQty(it.quantity)} {it.unit}
                    </span>
                    <span className="font-bold text-[#1B3A5C] tabular shrink-0">
                      {formatNumber(calculateLineTotal(it.quantity, it.unit_price))} {unitLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Date & Customer */}
            <div className="bg-white rounded-2xl p-4 border-2 border-[#DDD6C8] space-y-3.5">
              <div>
                <label className="block text-base font-bold text-[#1A1C1E] mb-1">
                  📅 ວັນ / ເດືອນ / ປີ ອອກບິນ
                </label>
                <input
                  type="date"
                  value={draft.bill_date}
                  onChange={(e) => onChangeDraft({ ...draft, bill_date: e.target.value })}
                  className="w-full min-h-[54px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-bold tabular"
                />
              </div>
              <div>
                <label className="block text-base font-bold text-[#1A1C1E] mb-1">
                  👤 ຊື່ລູກຄ້າ <span className="text-sm font-normal text-[#525B66]">(ບໍ່ໃສ່ກໍໄດ້)</span>
                </label>
                <input
                  type="text"
                  value={draft.customer_name}
                  onChange={(e) => onChangeDraft({ ...draft, customer_name: e.target.value })}
                  placeholder="ເຊັ່ນ ອ້າຍຄຳພັນ / ຊ່າງບຸນມີ"
                  className="w-full min-h-[54px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-semibold"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                    📞 ເບີໂທລູກຄ້າ <span className="font-normal text-[#525B66]">(ບໍ່ບັງຄັບ)</span>
                  </label>
                  <input
                    type="tel"
                    value={draft.customer_phone}
                    onChange={(e) => onChangeDraft({ ...draft, customer_phone: e.target.value })}
                    placeholder="020 xxxx xxxx"
                    className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-base font-semibold tabular"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                    📍 ສະຖານທີ່ສົ່ງເຄື່ອງ <span className="font-normal text-[#525B66]">(ບໍ່ບັງຄັບ)</span>
                  </label>
                  <input
                    type="text"
                    value={draft.customer_location}
                    onChange={(e) =>
                      onChangeDraft({ ...draft, customer_location: e.target.value })
                    }
                    placeholder="ເຊັ່ນ ບ້ານດົງໂດກ"
                    className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-base font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Delivery, Discount & Currency */}
            <div className="bg-white rounded-2xl p-4 border-2 border-[#DDD6C8] space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                    🚚 ຄ່າຂົນສົ່ງ ({unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={draft.delivery_fee || ''}
                    placeholder="0"
                    onChange={(e) =>
                      onChangeDraft({
                        ...draft,
                        delivery_fee: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[54px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-xl font-bold tabular"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                    🏷️ ສ່ວນຫຼຸດ ({unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={draft.discount || ''}
                    placeholder="0"
                    onChange={(e) =>
                      onChangeDraft({
                        ...draft,
                        discount: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[54px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-xl font-bold tabular"
                  />
                </div>
              </div>

              {/* Currency Switch */}
              <div className="pt-2 border-t border-[#EFECE4] space-y-3">
                <div className="text-base font-bold text-[#1A1C1E]">💱 ສະກຸນເງິນໃນບິນ</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSwitchCurrency('THB')}
                    className={`min-h-[50px] rounded-2xl font-bold text-base border-2 cursor-pointer transition ${
                      draft.currency === 'THB'
                        ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                        : 'bg-[#FAF9F6] text-[#1A1C1E] border-[#CBD5E1]'
                    }`}
                  >
                    🇹🇭 ເງິນບາດ (ບາດ)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchCurrency('LAK')}
                    className={`min-h-[50px] rounded-2xl font-bold text-base border-2 cursor-pointer transition ${
                      draft.currency === 'LAK'
                        ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                        : 'bg-[#FAF9F6] text-[#1A1C1E] border-[#CBD5E1]'
                    }`}
                  >
                    🇱🇦 ເງິນກີບ (ກີບ)
                  </button>
                </div>

                {draft.currency === 'THB' && (
                  <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#FAF9F6] border border-[#E5E0D5] cursor-pointer">
                    <div>
                      <div className="text-base font-bold text-[#1A1C1E]">
                        ສະແດງຍອດແປງເປັນກີບນຳທ້າຍບິນ
                      </div>
                      <div className="text-sm text-[#525B66] font-semibold tabular">
                        ເລດຮ້ານ: 1 ບາດ = {formatNumber(draft.exchange_rate)} ກີບ
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.show_lak_conversion}
                      onChange={(e) =>
                        onChangeDraft({ ...draft, show_lak_conversion: e.target.checked })
                      }
                      className="w-7 h-7 accent-[#1B3A5C] shrink-0"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* 3 GIANT Payment Status Buttons */}
            <div className="bg-white rounded-2xl p-4 border-2 border-[#DDD6C8] space-y-3.5">
              <div className="text-lg font-bold text-[#1A1C1E]">💰 ສະຖານະການຈ່າຍເງິນ</div>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSetPaymentStatus('paid')}
                  className={`min-h-[78px] px-2 rounded-2xl border-2 font-bold text-base flex flex-col items-center justify-center gap-1 cursor-pointer transition active:scale-95 ${
                    draft.payment_status === 'paid'
                      ? 'bg-[#157A45] text-white border-[#0F5A32] shadow-md'
                      : 'bg-[#E7F6EE] text-[#157A45] border-[#157A45]/35'
                  }`}
                >
                  <span className="text-2xl leading-none">✅</span>
                  <span>ຈ່າຍແລ້ວ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPaymentStatus('partial')}
                  className={`min-h-[78px] px-2 rounded-2xl border-2 font-bold text-base flex flex-col items-center justify-center gap-1 cursor-pointer transition active:scale-95 ${
                    draft.payment_status === 'partial'
                      ? 'bg-[#D98200] text-white border-[#A65E00] shadow-md'
                      : 'bg-[#FEF3DC] text-[#A65E00] border-[#D98200]/40'
                  }`}
                >
                  <span className="text-2xl leading-none">🟡</span>
                  <span>ມັດຈຳ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPaymentStatus('unpaid')}
                  className={`min-h-[78px] px-2 rounded-2xl border-2 font-bold text-base flex flex-col items-center justify-center gap-1 cursor-pointer transition active:scale-95 ${
                    draft.payment_status === 'unpaid'
                      ? 'bg-[#C1272D] text-white border-[#991B1B] shadow-md'
                      : 'bg-[#FDECEE] text-[#C1272D] border-[#C1272D]/35'
                  }`}
                >
                  <span className="text-2xl leading-none">🔴</span>
                  <span>ຍັງບໍ່ຈ່າຍ</span>
                </button>
              </div>

              {draft.payment_status === 'partial' && (
                <div className="p-4 rounded-2xl bg-[#FFFBEB] border-2 border-[#D98200]/60 space-y-2.5">
                  <label className="block text-base font-bold text-[#9A5800]">
                    ຈຳນວນເງິນທີ່ຈ່າຍມັດຈຳແລ້ວ ({unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={draft.paid_amount || ''}
                    placeholder="0"
                    onChange={(e) =>
                      onChangeDraft({
                        ...draft,
                        paid_amount: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-[#D98200] bg-white text-2xl font-bold tabular"
                  />
                  <div className="flex items-center justify-between pt-1 text-lg font-bold text-[#C1272D]">
                    <span>ຍອດຄ້າງຈ່າຍ:</span>
                    <span className="tabular">{formatMoney(totals.remainingAmount, draft.currency)}</span>
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                  📝 ໝາຍເຫດ <span className="font-normal text-[#525B66]">(ບໍ່ບັງຄັບ)</span>
                </label>
                <input
                  type="text"
                  value={draft.notes}
                  onChange={(e) => onChangeDraft({ ...draft, notes: e.target.value })}
                  placeholder="ເຊັ່ນ ສົ່ງມື້ອື່ນເຊົ້າ, ລົດຮ້ານໄປສົ່ງ"
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-base font-semibold"
                />
              </div>

              {/* QR Toggle */}
              <label className="flex items-center justify-between gap-3 pt-2 border-t border-[#EFECE4] cursor-pointer">
                <div>
                  <div className="text-base font-bold text-[#1A1C1E]">
                    📲 ແນບ QR ບັນຊີທະນາຄານທ້າຍບິນ
                  </div>
                  {!shop.qr_image_data && !shop.qr_lak_image_data && (
                    <div className="text-xs font-semibold text-[#A65E00]">
                      (ຍັງບໍ່ໄດ້ອັບໂຫຼດຮູບ QR — ໄປເພີ່ມໄດ້ໃນໜ້າ "ຕັ້ງຄ່າ")
                    </div>
                  )}
                </div>
                <input
                  type="checkbox"
                  checked={draft.show_qr}
                  onChange={(e) => onChangeDraft({ ...draft, show_qr: e.target.checked })}
                  className="w-7 h-7 accent-[#1B3A5C] shrink-0"
                />
              </label>
            </div>
          </div>
        )}

        {/* ================= STEP 3: PREVIEW & EXPORT ================= */}
        {step === 3 && (
          <div className="space-y-4">
            {/* Save Status Banner */}
            <div className="no-print">
              {saving && (
                <div className="p-3 rounded-2xl bg-[#EBF2FA] border border-[#1B3A5C]/25 text-[#1B3A5C] font-bold text-center text-base">
                  ກຳລັງບັນທຶກບິນຂຶ້ນຄລາວ...
                </div>
              )}
              {!saving && saveError && (
                <div className="p-3.5 rounded-2xl bg-[#FDECEE] border-2 border-[#C1272D]/35 flex items-center justify-between gap-2">
                  <span className="text-[#C1272D] font-bold text-sm">
                    ບັນທຶກບໍ່ສຳເລັດ: {saveError}
                  </span>
                  <button
                    type="button"
                    onClick={() => void performSave(true)}
                    className="px-3.5 py-2 rounded-xl bg-[#C1272D] text-white text-sm font-bold shrink-0 cursor-pointer"
                  >
                    ລອງໃໝ່
                  </button>
                </div>
              )}
              {!saving && !saveError && draft.id && (
                <div className="p-3 rounded-2xl bg-[#E7F6EE] border-2 border-[#157A45]/30 text-[#157A45] font-bold text-center text-base flex items-center justify-center gap-2">
                  <Check className="w-5 h-5" strokeWidth={3} />
                  <span>ບັນທຶກບິນ {draft.bill_no} ລົງຄລາວຮຽບຮ້ອຍແລ້ວ!</span>
                </div>
              )}

              {/* Google Drive Auto-Upload Status */}
              {shop.gdrive_webhook_url?.trim() && (
                <div className="mt-2">
                  {driveUploading && (
                    <div className="p-2.5 rounded-2xl bg-[#EBF2FA] border border-[#1B3A5C]/25 text-[#1B3A5C] font-bold text-center text-sm">
                      ☁️ ກຳລັງສົ່ງຮູບບິນລົງ Google Drive...
                    </div>
                  )}
                  {!driveUploading && driveError && (
                    <div className="p-2.5 rounded-2xl bg-[#FEF3DC] border border-[#D98200]/45 flex items-center justify-between gap-2 text-xs font-bold text-[#9A5800]">
                      <span>Google Drive: {driveError}</span>
                      <button
                        type="button"
                        onClick={() => void uploadCurrentBillToDrive(true)}
                        className="px-3 py-1.5 rounded-xl bg-[#D98200] text-white shrink-0 cursor-pointer"
                      >
                        ລອງອັບໂຫຼດໃໝ່
                      </button>
                    </div>
                  )}
                  {!driveUploading && !driveError && driveResult && (
                    <div className="p-2.5 rounded-2xl bg-[#EBF2FA] border border-[#1B3A5C]/25 flex items-center justify-between gap-2 text-xs font-bold text-[#1B3A5C]">
                      <span className="truncate">
                        ☁️ ບັນທຶກລົງ Google Drive ແລ້ວ ({driveResult.folderPath})
                      </span>
                      {driveResult.fileUrl && (
                        <a
                          href={driveResult.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1B3A5C] text-white shrink-0"
                        >
                          <span>ເປີດ</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bill Receipt Image Card */}
            <div className="print-only-wrapper">
              <BillReceiptCard
                innerRef={receiptRef}
                shop={shop}
                receipt={{
                  bill_no: draft.bill_no,
                  bill_date: draft.bill_date,
                  created_at: draft.created_at,
                  customer_name: draft.customer_name,
                  customer_phone: draft.customer_phone,
                  customer_location: draft.customer_location,
                  currency: draft.currency,
                  exchange_rate: draft.exchange_rate,
                  show_lak_conversion: draft.show_lak_conversion,
                  items: draft.items.map((it) => ({
                    item_name: it.item_name,
                    unit: it.unit,
                    quantity: it.quantity,
                    unit_price: it.unit_price,
                    line_total: calculateLineTotal(it.quantity, it.unit_price),
                  })),
                  subtotal: totals.subtotal,
                  delivery_fee: totals.deliveryFee,
                  discount: totals.discount,
                  total_amount: totals.totalAmount,
                  payment_status: draft.payment_status,
                  paid_amount: totals.paidAmount,
                  remaining_amount: totals.remainingAmount,
                  show_qr: draft.show_qr,
                  notes: draft.notes,
                }}
              />
            </div>

            {/* Export Actions */}
            <div className="no-print space-y-3 pt-1">
              <button
                type="button"
                disabled={exporting || saving}
                onClick={() => void handleShare()}
                className="w-full min-h-[66px] rounded-2xl bg-[#157A45] hover:bg-[#116337] text-white font-bold text-xl shadow-lg border-b-4 border-[#0D4D2B] flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.98] disabled:opacity-60"
              >
                <Share2 className="w-6 h-6" strokeWidth={2.5} />
                <span>{exporting ? 'ກຳລັງສ້າງຮູບບິນ...' : 'ສົ່ງຮູບບິນ (WhatsApp / Messenger)'}</span>
              </button>

              <button
                type="button"
                disabled={exporting || saving}
                onClick={() => void handleDownload()}
                className="w-full min-h-[58px] rounded-2xl bg-[#1B3A5C] hover:bg-[#132B45] text-white font-bold text-lg shadow border-b-4 border-[#0E2034] flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.98] disabled:opacity-60"
              >
                <Download className="w-6 h-6" />
                <span>ບັນທຶກຮູບບິນລົງມືຖື</span>
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void handlePrint()}
                  className="min-h-[54px] rounded-2xl bg-white hover:bg-[#FAF9F6] text-[#1A1C1E] border-2 border-[#DDD6C8] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-5 h-5" />
                  <span>ປິ້ນ / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[54px] rounded-2xl bg-white hover:bg-[#FAF9F6] text-[#1A1C1E] border-2 border-[#DDD6C8] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-5 h-5" />
                  <span>ແກ້ໄຂບິນ</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  lastSavedSigRef.current = '';
                  lastDriveSigRef.current = '';
                  setDriveResult(null);
                  setDriveError('');
                  onStartFreshBill();
                  setStep(1);
                }}
                className="w-full min-h-[58px] rounded-2xl bg-[#C84B14] hover:bg-[#B23E0E] text-white font-bold text-lg border-b-4 border-[#9C380C] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-6 h-6" strokeWidth={2.8} />
                <span>ອອກບິນໃໝ່ຕໍ່ເລີຍ</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Sticky Action Bar for Step 1 & Step 2 */}
      {(step === 1 || step === 2) && (
        <div className="no-print fixed bottom-[82px] left-0 right-0 z-30 bg-white border-t-2 border-[#DDD6C8] px-4 py-3 shadow-[0_-6px_20px_rgba(27,58,92,0.12)]">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#525B66]">
                {step === 1
                  ? `${draft.items.length} ລາຍການ`
                  : draft.show_lak_conversion && draft.currency === 'THB'
                    ? `≈ ${formatNumber(totals.totalLakEquivalent)} ກີບ`
                    : 'ຍອດລວມທັງໝົດ'}
              </div>
              <div className="text-xl sm:text-2xl font-bold text-[#1B3A5C] tabular leading-tight truncate">
                {formatMoney(step === 1 ? totals.subtotal : totals.totalAmount, draft.currency)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (draft.items.length === 0) {
                  onToast('ກະລຸນາເລືອກວັດສະດຸຢ່າງໜ້ອຍ 1 ລາຍການກ່ອນ', 'error');
                  return;
                }
                setStep(step === 1 ? 2 : 3);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[56px] px-6 rounded-2xl bg-[#C84B14] hover:bg-[#B23E0E] text-white font-bold text-lg border-b-4 border-[#9C380C] inline-flex items-center gap-2 shrink-0 cursor-pointer active:scale-95"
            >
              <span>{step === 1 ? 'ຕໍ່ໄປ' : 'ເບິ່ງໃບບິນ'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Custom One-Off Item Modal */}
      {showCustomModal && (
        <div
          className="no-print fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddCustomItem}
            className="bg-white w-full max-w-md rounded-3xl border-2 border-[#DDD6C8] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#1B3A5C]">ພິມລາຍການສິນຄ້າອື່ນເອງ</h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                aria-label="ປິດ"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ຊື່ລາຍການ</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="ເຊັ່ນ ຄ່າແຮງຍົກເສົາ / ຕະປູ"
                className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-lg font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ຈຳນວນ</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-lg font-bold tabular"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ຫົວໜ່ວຍ</label>
                <input
                  type="text"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  list="common-unit-list"
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-lg font-semibold"
                />
                <datalist id="common-unit-list">
                  {COMMON_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                ລາຄາຕໍ່ໜ່ວຍ ({unitLabel})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[54px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-xl font-bold tabular"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="min-h-[54px] rounded-2xl bg-[#F1EFE9] text-[#1A1C1E] font-bold text-lg border-2 border-[#DDD6C8] cursor-pointer"
              >
                ຍົກເລີກ
              </button>
              <button
                type="submit"
                className="min-h-[54px] rounded-2xl bg-[#C84B14] text-white font-bold text-lg border-b-4 border-[#9C380C] cursor-pointer"
              >
                ເພີ່ມໃສ່ບິນ
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
