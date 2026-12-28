import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Edit3,
  ExternalLink,
  LogOut,
  Plus,
  QrCode,
  Save,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { createProduct, deleteProduct, updateProduct, updateShop } from '../lib/api';
import { formatNumber } from '../lib/billing';
import { testGDriveConnection } from '../lib/gdrive';
import { compressQrImage } from '../lib/imageUtils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  COMMON_UNITS,
  PRODUCT_CATEGORIES,
  type Currency,
  type Product,
  type Shop,
} from '../types';

interface SettingsPageProps {
  shop: Shop;
  products: Product[];
  userEmail: string;
  onShopUpdated: (next: Shop) => void;
  onProductsChanged: (next: Product[]) => void;
  onSignOut: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  shop,
  products,
  userEmail,
  onShopUpdated,
  onProductsChanged,
  onSignOut,
  onToast,
}) => {
  const [name, setName] = useState(shop.name);
  const [phone, setPhone] = useState(String(shop.phone ?? ''));
  const [address, setAddress] = useState(shop.address);
  const [defaultCurrency, setDefaultCurrency] = useState<Currency>(shop.default_currency);
  const [exchangeRate, setExchangeRate] = useState(String(shop.exchange_rate_thb_to_lak || 660));
  const [qrLabel, setQrLabel] = useState(shop.qr_label || 'ບັນຊີເງິນບາດ (THB)');
  const [qrImageData, setQrImageData] = useState(shop.qr_image_data);
  const [qrLakLabel, setQrLakLabel] = useState(shop.qr_lak_label || 'ບັນຊີເງິນກີບ (BCEL One)');
  const [qrLakImageData, setQrLakImageData] = useState(shop.qr_lak_image_data || '');
  const [billPrefix, setBillPrefix] = useState(shop.bill_prefix || 'B');
  const [gdriveWebhookUrl, setGdriveWebhookUrl] = useState(shop.gdrive_webhook_url || '');
  const [gdriveRootFolder, setGdriveRootFolder] = useState(
    shop.gdrive_root_folder || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ'
  );
  const [gdriveSecret, setGdriveSecret] = useState(shop.gdrive_secret || 'kongchan-drive-2026');
  const [gdriveAutoUpload, setGdriveAutoUpload] = useState(shop.gdrive_auto_upload ?? true);
  const [showDriveSettings, setShowDriveSettings] = useState(false);
  const [testingDrive, setTestingDrive] = useState(false);
  const [driveFolderUrl, setDriveFolderUrl] = useState('');
  const [savingShop, setSavingShop] = useState(false);

  const [catFilter, setCatFilter] = useState<string>('ທັງໝົດ');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [pUnit, setPUnit] = useState('ຕົ້ນ');
  const [pPrice, setPPrice] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const qrThbInputRef = useRef<HTMLInputElement | null>(null);
  const qrLakInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(PRODUCT_CATEGORIES);
    for (const p of products) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    return ['ທັງໝົດ', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(
    () => (catFilter === 'ທັງໝົດ' ? products : products.filter((p) => p.category === catFilter)),
    [products, catFilter]
  );

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseFloat(exchangeRate);
    if (!name.trim()) {
      onToast('ກະລຸນາໃສ່ຊື່ຮ້ານ', 'error');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      onToast('ເລດແລກປ່ຽນບາດ→ກີບຕ້ອງຫຼາຍກວ່າ 0', 'error');
      return;
    }
    setSavingShop(true);
    try {
      const updated = await updateShop(shop.id, {
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        default_currency: defaultCurrency,
        exchange_rate_thb_to_lak: rate,
        qr_image_data: qrImageData,
        qr_label: qrLabel.trim() || 'ບັນຊີເງິນບາດ (THB)',
        qr_lak_image_data: qrLakImageData,
        qr_lak_label: qrLakLabel.trim() || 'ບັນຊີເງິນກີບ (BCEL One)',
        bill_prefix: (billPrefix.trim() || 'B').toUpperCase(),
        gdrive_webhook_url: gdriveWebhookUrl.trim(),
        gdrive_root_folder: gdriveRootFolder.trim() || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ',
        gdrive_secret: gdriveSecret.trim() || 'kongchan-drive-2026',
        gdrive_auto_upload: gdriveAutoUpload,
      });
      onShopUpdated(updated);
      onToast('ບັນທຶກຂໍ້ມູນຮ້ານ ແລະ ການຕັ້ງຄ່າແລ້ວ!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ບັນທຶກຂໍ້ມູນຮ້ານບໍ່ສຳເລັດ', 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const handleTestDrive = async () => {
    setTestingDrive(true);
    try {
      const res = await testGDriveConnection({
        webhookUrl: gdriveWebhookUrl,
        secret: gdriveSecret,
        rootFolder: gdriveRootFolder,
      });
      setDriveFolderUrl(res.folderUrl);
      onToast(`ເຊື່ອມຕໍ່ Google Drive ສຳເລັດ! (ໂຟເດີ: ${res.folderName})`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ເຊື່ອມຕໍ່ Google Drive ບໍ່ສຳເລັດ', 'error');
    } finally {
      setTestingDrive(false);
    }
  };

  const handleQrFileChange = async (
    target: 'THB' | 'LAK',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressQrImage(file, 900);
      if (target === 'THB') setQrImageData(compressed);
      else setQrLakImageData(compressed);
      onToast(
        `ໂຫຼດຮູບ QR ${target === 'THB' ? 'ເງິນບາດ' : 'ເງິນກີບ'} ແລ້ວ — ກົດ "ບັນທຶກຂໍ້ມູນຮ້ານ" ເພື່ອເກັບໄວ້!`,
        'info'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ໂຫຼດຮູບ QR ບໍ່ສຳເລັດ', 'error');
    } finally {
      if (target === 'THB' && qrThbInputRef.current) qrThbInputRef.current.value = '';
      if (target === 'LAK' && qrLakInputRef.current) qrLakInputRef.current.value = '';
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory(PRODUCT_CATEGORIES[0]);
    setPUnit('ຕົ້ນ');
    setPPrice('');
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setPName(p.name);
    setPCategory(p.category);
    setPUnit(p.unit);
    setPPrice(String(p.price_thb));
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(pPrice);
    if (!pName.trim() || !Number.isFinite(price) || price < 0) {
      onToast('ກະລຸນາໃສ່ຊື່ສິນຄ້າ ແລະ ລາຄາໃຫ້ຖືກຕ້ອງ', 'error');
      return;
    }
    setSavingProduct(true);
    try {
      if (editingProduct) {
        const updated = await updateProduct(editingProduct.id, {
          name: pName,
          category: pCategory,
          unit: pUnit,
          price_thb: price,
        });
        onProductsChanged(products.map((p) => (p.id === updated.id ? updated : p)));
        onToast(`ແກ້ໄຂ "${updated.name}" ແລ້ວ!`, 'success');
      } else {
        const maxSort = products.reduce((m, p) => Math.max(m, p.sort_order), 0);
        const created = await createProduct(shop.id, {
          name: pName,
          category: pCategory,
          unit: pUnit,
          price_thb: price,
          sort_order: maxSort + 1,
        });
        onProductsChanged([...products, created]);
        onToast(`ເພີ່ມ "${created.name}" ແລ້ວ!`, 'success');
      }
      setProductModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ບັນທຶກສິນຄ້າບໍ່ສຳເລັດ', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    try {
      await deleteProduct(deleteTarget.id);
      onProductsChanged(products.filter((p) => p.id !== deleteTarget.id));
      onToast(`ລຶບ "${deleteTarget.name}" ແລ້ວ`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ລຶບສິນຄ້າບໍ່ສຳເລັດ', 'error');
    } finally {
      setDeletingProduct(false);
    }
  };

  return (
    <div className="pb-28">
      <header className="bg-[#1B3A5C] text-white px-4 py-4 sticky top-0 z-30 shadow-md">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-xl font-bold">⚙️ ຕັ້ງຄ່າຮ້ານ & ຈັດການລາຄາສິນຄ້າ</h1>
          <p className="text-sm text-white/85">
            ແກ້ໄຂແລ້ວຊິ້ງຂຶ້ນຄລາວໄປທຸກເຄື່ອງພໍ່-ແມ່-ລູກທັນທີ
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {/* Shop Info & QR Form */}
        <form
          onSubmit={handleSaveShop}
          className="bg-white rounded-3xl p-5 border-2 border-[#DDD6C8] shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 text-[#1B3A5C]">
            <Store className="w-6 h-6" />
            <h2 className="text-xl font-bold">ຂໍ້ມູນຮ້ານ & ເລດແລກປ່ຽນ</h2>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
              ຊື່ຮ້ານ (ສະແດງຫົວບິນ)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-bold"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ເບີໂທຮ້ານ</label>
            <input
              type="tel"
              inputMode="tel"
              placeholder="020 xxxx xxxx"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-semibold tabular"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
              ທີ່ຢູ່ຮ້ານ <span className="font-normal text-[#525B66]">(ບໍ່ບັງຄັບ)</span>
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="ເຊັ່ນ ບ້ານ..., ເມືອງ..., ແຂວງ..."
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-base font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                1 ບາດ = ຈັກກີບ?
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-full min-h-[52px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-xl font-bold tabular"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                ຕົວອັກສອນນຳໜ້າບິນ
              </label>
              <input
                type="text"
                maxLength={5}
                value={billPrefix}
                onChange={(e) => setBillPrefix(e.target.value)}
                className="w-full min-h-[52px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-xl font-bold uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
              ສະກຸນເງິນເລີ່ມຕົ້ນເວລາອອກບິນໃໝ່
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDefaultCurrency('THB')}
                className={`min-h-[48px] rounded-2xl font-bold border-2 cursor-pointer ${
                  defaultCurrency === 'THB'
                    ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                    : 'bg-[#FAF9F6] border-[#CBD5E1] text-[#1A1C1E]'
                }`}
              >
                🇹🇭 ບາດ (THB)
              </button>
              <button
                type="button"
                onClick={() => setDefaultCurrency('LAK')}
                className={`min-h-[48px] rounded-2xl font-bold border-2 cursor-pointer ${
                  defaultCurrency === 'LAK'
                    ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                    : 'bg-[#FAF9F6] border-[#CBD5E1] text-[#1A1C1E]'
                }`}
              >
                🇱🇦 ກີບ (LAK)
              </button>
            </div>
          </div>

          {/* Dual Bank QR Upload (THB + LAK) */}
          <div className="pt-3 border-t border-[#EFECE4] space-y-4">
            <div className="flex items-center gap-2 text-[#1B3A5C]">
              <QrCode className="w-5 h-5" />
              <span className="text-base font-bold">QR ບັນຊີທະນາຄານ (ຮອງຮັບທັງເງິນບາດ & ເງິນກີບ)</span>
            </div>

            {/* QR 1: THB (Red) */}
            <div className="p-3.5 rounded-2xl bg-[#FFF5F5] border-2 border-[#C1272D]/40 space-y-2.5">
              <div className="text-sm font-bold text-[#C1272D]">🇹🇭 1. QR ບັນຊີເງິນບາດ (THB — ສີແດງ)</div>
              {qrImageData ? (
                <div className="flex items-center gap-4">
                  <img
                    src={qrImageData}
                    alt="ຕົວຢ່າງ QR ເງິນບາດ"
                    className="w-24 h-24 object-contain bg-white rounded-xl border-2 border-[#C1272D] p-1 shrink-0"
                  />
                  <div className="flex-1 space-y-2">
                    <button
                      type="button"
                      onClick={() => qrThbInputRef.current?.click()}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#C1272D] text-white font-bold text-sm cursor-pointer"
                    >
                      ປ່ຽນຮູບ QR ເງິນບາດ
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrImageData('')}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white text-[#C1272D] border border-[#C1272D]/40 font-bold text-sm cursor-pointer"
                    >
                      ລຶບຮູບ QR ນີ້ອອກ
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => qrThbInputRef.current?.click()}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-dashed border-[#C1272D]/55 bg-white text-[#C1272D] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-5 h-5" />
                  <span>ອັບໂຫຼດຮູບ QR ເງິນບາດ (THB)</span>
                </button>
              )}
              <input
                ref={qrThbInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleQrFileChange('THB', e)}
                className="hidden"
              />
              <input
                type="text"
                value={qrLabel}
                onChange={(e) => setQrLabel(e.target.value)}
                placeholder="ຊື່/ເລກບັນຊີເງິນບາດ ເຊັ່ນ BCEL ບາດ 010-xx-xxxx"
                className="w-full min-h-[46px] px-3.5 rounded-xl border-2 border-[#C1272D]/40 bg-white text-[#C1272D] text-sm font-bold"
              />
            </div>

            {/* QR 2: LAK (Blue) */}
            <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border-2 border-[#1D4ED8]/40 space-y-2.5">
              <div className="text-sm font-bold text-[#1D4ED8]">🇱🇦 2. QR ບັນຊີເງິນກີບ (LAK — ສີຟ້າ)</div>
              {qrLakImageData ? (
                <div className="flex items-center gap-4">
                  <img
                    src={qrLakImageData}
                    alt="ຕົວຢ່າງ QR ເງິນກີບ"
                    className="w-24 h-24 object-contain bg-white rounded-xl border-2 border-[#1D4ED8] p-1 shrink-0"
                  />
                  <div className="flex-1 space-y-2">
                    <button
                      type="button"
                      onClick={() => qrLakInputRef.current?.click()}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1D4ED8] text-white font-bold text-sm cursor-pointer"
                    >
                      ປ່ຽນຮູບ QR ເງິນກີບ
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrLakImageData('')}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white text-[#C1272D] border border-[#C1272D]/40 font-bold text-sm cursor-pointer"
                    >
                      ລຶບຮູບ QR ນີ້ອອກ
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => qrLakInputRef.current?.click()}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-dashed border-[#1D4ED8]/55 bg-white text-[#1D4ED8] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-5 h-5" />
                  <span>ອັບໂຫຼດຮູບ QR ເງິນກີບ (LAK)</span>
                </button>
              )}
              <input
                ref={qrLakInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleQrFileChange('LAK', e)}
                className="hidden"
              />
              <input
                type="text"
                value={qrLakLabel}
                onChange={(e) => setQrLakLabel(e.target.value)}
                placeholder="ຊື່/ເລກບັນຊີເງິນກີບ ເຊັ່ນ BCEL One ກີບ 010-xx-xxxx"
                className="w-full min-h-[46px] px-3.5 rounded-xl border-2 border-[#1D4ED8]/40 bg-white text-[#1D4ED8] text-sm font-bold"
              />
            </div>
          </div>

          {/* Collapsible Google Drive Settings (hidden by default for clean parent UI) */}
          <div className="pt-3 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={() => setShowDriveSettings((v) => !v)}
              className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#FAF9F6] hover:bg-[#F1EFE9] border border-[#DDD6C8] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#525B66]">
                <CloudUpload className="w-4 h-4 text-[#1B3A5C]" />
                <span>ຕັ້ງຄ່າຂັ້ນສູງ (Google Drive)</span>
                {gdriveWebhookUrl.trim() ? (
                  <span className="px-2 py-0.5 rounded-full bg-[#E7F6EE] text-[#157A45] text-xs font-bold">
                    ເຊື່ອມຕໍ່ແລ້ວ
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-[#EFECE4] text-[#525B66] text-xs font-bold">
                    ເຊື່ອງໄວ້
                  </span>
                )}
              </span>
              {showDriveSettings ? (
                <ChevronUp className="w-5 h-5 text-[#525B66]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#525B66]" />
              )}
            </button>

            {showDriveSettings && (
              <div className="mt-3 p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#DDD6C8] space-y-3">
                <div className="p-3 rounded-2xl bg-[#EBF2FA]/70 border border-[#1B3A5C]/20 text-xs font-semibold text-[#1B3A5C] leading-relaxed">
                  ໂຄງສ້າງໂຟເດີ:{' '}
                  <strong>
                    {gdriveRootFolder || 'ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ - ບິນ'} / YYYY-MM / YYYY-MM-DD /
                    ຮູບບິນ.jpg
                  </strong>
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                    Google Apps Script Web App URL
                  </label>
                  <input
                    type="url"
                    value={gdriveWebhookUrl}
                    onChange={(e) => setGdriveWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full min-h-[50px] px-4 rounded-2xl border-2 border-[#CBD5E1] bg-white text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                      ຊື່ໂຟເດີຫຼັກໃນ Drive
                    </label>
                    <input
                      type="text"
                      value={gdriveRootFolder}
                      onChange={(e) => setGdriveRootFolder(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-white text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                      ລະຫັດລັບ (Secret Key)
                    </label>
                    <input
                      type="text"
                      value={gdriveSecret}
                      onChange={(e) => setGdriveSecret(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-white text-sm font-mono font-semibold"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-[#E5E0D5] cursor-pointer">
                  <div>
                    <div className="text-sm font-bold text-[#1A1C1E]">
                      ສົ່ງຮູບບິນຂຶ້ນ Google Drive ອັດຕະໂນມັດ
                    </div>
                    <div className="text-xs text-[#525B66]">
                      ເມື່ອອອກບິນແລ້ວຈະສ້າງໂຟເດີວັນທີ ແລະ ອັບໂຫຼດຮູບ PNG ໃຫ້ເອງ
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={gdriveAutoUpload}
                    onChange={(e) => setGdriveAutoUpload(e.target.checked)}
                    className="w-6 h-6 accent-[#1B3A5C] shrink-0"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={testingDrive || !gdriveWebhookUrl.trim()}
                    onClick={() => void handleTestDrive()}
                    className="flex-1 min-h-[48px] px-4 rounded-2xl bg-[#E7F6EE] text-[#157A45] border-2 border-[#157A45]/35 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>
                      {testingDrive ? 'ກຳລັງທົດສອບ...' : 'ທົດສອບການເຊື່ອມຕໍ່ Google Drive'}
                    </span>
                  </button>
                  {driveFolderUrl && (
                    <a
                      href={driveFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[48px] px-4 rounded-2xl bg-white border-2 border-[#1B3A5C]/30 text-[#1B3A5C] font-bold text-sm inline-flex items-center justify-center gap-1.5"
                    >
                      <span>ເປີດໂຟເດີ Drive</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingShop}
            className="w-full min-h-[58px] rounded-2xl bg-[#1B3A5C] hover:bg-[#132B45] text-white font-bold text-lg border-b-4 border-[#0E2034] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-5 h-5" />
            <span>{savingShop ? 'ກຳລັງບັນທຶກ...' : 'ບັນທຶກຂໍ້ມູນຮ້ານ'}</span>
          </button>
        </form>

        {/* Product Catalog Management */}
        <section className="bg-white rounded-3xl p-5 border-2 border-[#DDD6C8] shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#1B3A5C]">
                🧱 ລາຍການສິນຄ້າ ({products.length})
              </h2>
              <p className="text-xs font-semibold text-[#525B66]">
                ລາຄາຫຼັກເປັນເງິນບາດ (ລະບົບແປງກີບໃຫ້ອັດຕະໂນມັດ)
              </p>
            </div>
            <button
              type="button"
              onClick={openAddProduct}
              className="min-h-[48px] px-4 rounded-2xl bg-[#C84B14] hover:bg-[#B23E0E] text-white font-bold text-base inline-flex items-center gap-1.5 border-b-4 border-[#9C380C] cursor-pointer shrink-0"
            >
              <Plus className="w-5 h-5" />
              <span>ເພີ່ມໃໝ່</span>
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`shrink-0 min-h-[42px] px-3.5 rounded-xl text-sm font-bold border-2 cursor-pointer ${
                  catFilter === cat
                    ? 'bg-[#1B3A5C] text-white border-[#1B3A5C]'
                    : 'bg-[#FAF9F6] text-[#1A1C1E] border-[#DDD6C8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#EFECE4]">
            {filteredProducts.length === 0 ? (
              <div className="py-6 text-center text-[#525B66] font-bold">
                ຍັງບໍ່ມີສິນຄ້າໃນໝວດນີ້
              </div>
            ) : (
              filteredProducts.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[#1A1C1E] leading-snug">{p.name}</div>
                    <div className="text-sm text-[#525B66] font-semibold">
                      {p.category} · ຫົວໜ່ວຍ: {p.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right mr-1">
                      <div className="text-base font-bold text-[#1B3A5C] tabular">
                        {formatNumber(p.price_thb)} ບາດ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditProduct(p)}
                      aria-label={`ແກ້ໄຂ ${p.name}`}
                      className="w-11 h-11 rounded-xl bg-[#EBF2FA] text-[#1B3A5C] flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`ລຶບ ${p.name}`}
                      className="w-11 h-11 rounded-xl bg-[#FDECEE] text-[#C1272D] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Account Card */}
        <section className="bg-white rounded-3xl p-5 border-2 border-[#DDD6C8] shadow-sm space-y-3">
          <div className="text-base font-bold text-[#1A1C1E]">ບັນຊີທີ່ກຳລັງໃຊ້ງານ</div>
          <div className="p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#E5E0D5] text-base font-semibold text-[#1B3A5C] break-all">
            {userEmail}
          </div>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="w-full min-h-[54px] rounded-2xl bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/30 font-bold text-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>ອອກຈາກລະບົບ</span>
          </button>
        </section>
      </main>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white w-full max-w-md rounded-3xl border-2 border-[#DDD6C8] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#1B3A5C]">
                {editingProduct ? 'ແກ້ໄຂສິນຄ້າ' : 'ເພີ່ມສິນຄ້າໃໝ່'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                aria-label="ປິດ"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">
                ຊື່ສິນຄ້າ / ຂະໜາດ
              </label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="ເຊັ່ນ ເສົາປູນ 18×18 ຊມ (ຍາວ 5 ແມັດ)"
                className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-base font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ໝວດໝູ່</label>
              <input
                type="text"
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                list="product-category-list"
                className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-base font-semibold"
              />
              <datalist id="product-category-list">
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ຫົວໜ່ວຍ</label>
                <input
                  type="text"
                  required
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  list="product-unit-list"
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-base font-semibold"
                />
                <datalist id="product-unit-list">
                  {COMMON_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-bold text-[#1A1C1E] mb-1">ລາຄາ (ບາດ)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="1500"
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-[#CBD5E1] text-xl font-bold tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="min-h-[54px] rounded-2xl bg-[#F1EFE9] border-2 border-[#DDD6C8] font-bold text-lg cursor-pointer"
              >
                ຍົກເລີກ
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="min-h-[54px] rounded-2xl bg-[#C84B14] text-white border-b-4 border-[#9C380C] font-bold text-lg cursor-pointer disabled:opacity-60"
              >
                {savingProduct ? 'ກຳລັງບັນທຶກ...' : 'ບັນທຶກ'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ຢືນຢັນການລຶບສິນຄ້າ?"
        message={`ຕ້ອງການລຶບ "${deleteTarget?.name || ''}" ອອກຈາກລາຍການສິນຄ້າບໍ່? (ບິນເກົ່າທີ່ເຄີຍອອກໄປແລ້ວຈະຍັງຢູ່ຄົບຄືເກົ່າ)`}
        confirmText="ລຶບສິນຄ້າ"
        loading={deletingProduct}
        onConfirm={() => void handleDeleteProduct()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={confirmLogout}
        title="ອອກຈາກລະບົບ?"
        message="ຖ້າອອກແລ້ວ ຕ້ອງໄດ້ໃສ່ອີເມວ ແລະ ລະຫັດຜ່ານໃໝ່ເພື່ອເຂົ້າໃຊ້ບິນຮ້ານ."
        confirmText="ອອກຈາກລະບົບ"
        onConfirm={() => {
          setConfirmLogout(false);
          void onSignOut();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
};
