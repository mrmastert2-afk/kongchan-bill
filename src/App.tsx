import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { RefreshCw } from 'lucide-react';
import { supabase } from './lib/supabase';
import { fetchBillsWithItems, fetchProducts, initializeAndLoadShop } from './lib/api';
import { billNoHead, generateNextBillNo, getTodayIso } from './lib/billing';
import { getLastIssuedSeq, recordIssuedBillNos } from './lib/billCounter';
import { BottomNav } from './components/BottomNav';
import { Toast, type ToastMessage } from './components/Toast';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { CreateBillPage } from './pages/CreateBillPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  AppTab,
  BillWithItems,
  DraftBill,
  PaymentStatus,
  Product,
  Shop,
} from './types';

function makeEmptyDraft(shop: Shop, existingBills: BillWithItems[]): DraftBill {
  const today = getTodayIso();
  const prefix = shop.bill_prefix || 'B';
  // Count from the highest number ever saved, not only from bills still in
  // history, so deleting history never makes a number repeat.
  const billNo = generateNextBillNo(
    prefix,
    today,
    existingBills.map((b) => b.bill_no),
    getLastIssuedSeq(shop.id, billNoHead(prefix, today))
  );
  return {
    bill_no: billNo,
    bill_date: today,
    customer_name: '',
    customer_phone: '',
    customer_location: '',
    currency: shop.default_currency || 'THB',
    exchange_rate: Number(shop.exchange_rate_thb_to_lak) || 660,
    show_lak_conversion: false,
    items: [],
    delivery_fee: 0,
    discount: 0,
    payment_status: 'unpaid',
    paid_amount: 0,
    show_qr: Boolean(shop.qr_image_data || shop.qr_lak_image_data),
    notes: '',
  };
}

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [bills, setBills] = useState<BillWithItems[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [createInitialStep, setCreateInitialStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<DraftBill | null>(null);
  const [historyFilter, setHistoryFilter] = useState<PaymentStatus | 'all'>('all');
  const [selectedHistoryBill, setSelectedHistoryBill] = useState<BillWithItems | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  // Auth listener
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      if (!nextSession) {
        setShop(null);
        setProducts([]);
        setBills([]);
        setDraft(null);
        setActiveTab('home');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Load shop + products + bills after login
  const loadWorkspace = useCallback(async () => {
    if (!session) return;
    setLoadingData(true);
    setLoadError('');
    try {
      const loadedShop = await initializeAndLoadShop();
      const [loadedProducts, loadedBills] = await Promise.all([
        fetchProducts(loadedShop.id),
        fetchBillsWithItems(loadedShop.id),
      ]);
      // Remember every bill number already in history (safe start for
      // installs that had bills before this counter existed).
      recordIssuedBillNos(
        loadedShop.id,
        loadedBills.map((b) => b.bill_no)
      );
      setShop(loadedShop);
      setProducts(loadedProducts);
      setBills(loadedBills);
      setDraft((prev) => prev || makeEmptyDraft(loadedShop, loadedBills));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'ໂຫຼດຂໍ້ມູນຮ້ານບໍ່ສຳເລັດ');
    } finally {
      setLoadingData(false);
    }
  }, [session]);

  useEffect(() => {
    if (session && !shop) {
      void loadWorkspace();
    }
  }, [session, shop, loadWorkspace]);

  const unpaidCount = useMemo(
    () => bills.filter((b) => b.payment_status !== 'paid').length,
    [bills]
  );

  const handleStartNewBill = () => {
    if (!shop) return;
    setDraft(makeEmptyDraft(shop, bills));
    setCreateInitialStep(1);
    setActiveTab('create');
    window.scrollTo({ top: 0 });
  };

  const handleEditBill = (bill: BillWithItems) => {
    if (!shop) return;
    setDraft({
      id: bill.id,
      created_at: bill.created_at,
      bill_no: bill.bill_no,
      bill_date: bill.bill_date,
      customer_name: bill.customer_name,
      customer_phone: bill.customer_phone,
      customer_location: bill.customer_location,
      currency: bill.currency,
      exchange_rate: Number(bill.exchange_rate) || shop.exchange_rate_thb_to_lak,
      show_lak_conversion: bill.show_lak_conversion,
      items: bill.bill_items.map((it) => {
        const matchedProd = products.find((p) => p.id === it.product_id);
        return {
          localId: `e-${it.id}`,
          product_id: it.product_id,
          item_name: it.item_name,
          unit: it.unit,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
          base_price_thb: matchedProd ? matchedProd.price_thb : undefined,
        };
      }),
      delivery_fee: Number(bill.delivery_fee),
      discount: Number(bill.discount),
      payment_status: bill.payment_status,
      paid_amount: Number(bill.paid_amount),
      show_qr: bill.show_qr,
      notes: bill.notes,
    });
    setCreateInitialStep(1);
    setActiveTab('create');
    window.scrollTo({ top: 0 });
  };

  const handleBillSaved = (saved: BillWithItems) => {
    recordIssuedBillNos(saved.shop_id, [saved.bill_no]);
    setBills((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      const next = exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [saved, ...prev];
      return next.sort((a, b) =>
        b.bill_date === a.bill_date
          ? b.created_at.localeCompare(a.created_at)
          : b.bill_date.localeCompare(a.bill_date)
      );
    });
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    showToast('ອອກຈາກລະບົບແລ້ວ', 'info');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-xl font-bold text-[#1B3A5C]">ກຳລັງເປີດລະບົບ...</div>
          <div className="text-sm text-[#525B66]">ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ</div>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
        <AuthPage onToast={showToast} />
      </>
    );
  }

  if (loadingData || (!shop && !loadError)) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border-2 border-[#DDD6C8] text-center space-y-3 shadow-sm max-w-sm w-full">
          <RefreshCw className="w-10 h-10 text-[#1B3A5C] animate-spin mx-auto" />
          <div className="text-xl font-bold text-[#1B3A5C]">ກຳລັງໂຫຼດຂໍ້ມູນຮ້ານ...</div>
          <p className="text-sm text-[#525B66]">ກະລຸນາລໍຖ້າຈັກໜ່ອຍ</p>
        </div>
      </div>
    );
  }

  if (loadError || !shop) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-6 border-2 border-[#C1272D]/35 text-center space-y-4 max-w-sm w-full">
          <div className="text-xl font-bold text-[#C1272D]">ໂຫຼດຂໍ້ມູນຮ້ານບໍ່ສຳເລັດ</div>
          <p className="text-base text-[#525B66]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="w-full min-h-[54px] rounded-2xl bg-[#1B3A5C] text-white font-bold text-lg cursor-pointer"
          >
            ລອງໂຫຼດໃໝ່
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full min-h-[48px] rounded-2xl bg-[#FDECEE] text-[#C1272D] font-bold text-base cursor-pointer"
          >
            ອອກຈາກລະບົບ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1A1C1E]">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {activeTab === 'home' && (
        <HomePage
          shop={shop}
          bills={bills}
          onStartNewBill={handleStartNewBill}
          onOpenHistory={(filter) => {
            setHistoryFilter(filter);
            setSelectedHistoryBill(null);
            setActiveTab('history');
            window.scrollTo({ top: 0 });
          }}
          onViewBill={(bill) => {
            setHistoryFilter('all');
            setSelectedHistoryBill(bill);
            setActiveTab('history');
          }}
        />
      )}

      {activeTab === 'create' && draft && (
        <CreateBillPage
          shop={shop}
          products={products}
          bills={bills}
          draft={draft}
          initialStep={createInitialStep}
          onChangeDraft={setDraft}
          onBillSaved={handleBillSaved}
          onStartFreshBill={() => {
            setDraft(makeEmptyDraft(shop, bills));
            setCreateInitialStep(1);
          }}
          onExitHome={() => {
            setActiveTab('home');
            window.scrollTo({ top: 0 });
          }}
          onToast={showToast}
        />
      )}

      {activeTab === 'history' && (
        <HistoryPage
          key={historyFilter}
          shop={shop}
          bills={bills}
          initialStatusFilter={historyFilter}
          selectedBill={selectedHistoryBill}
          onSelectBill={setSelectedHistoryBill}
          onBillUpdated={handleBillSaved}
          onBillDeleted={(id) => setBills((prev) => prev.filter((b) => b.id !== id))}
          onEditBill={handleEditBill}
          onToast={showToast}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          shop={shop}
          products={products}
          userEmail={session.user.email || ''}
          onShopUpdated={(nextShop) => {
            setShop(nextShop);
            setDraft((prev) =>
              prev && !prev.id
                ? {
                    ...prev,
                    exchange_rate: Number(nextShop.exchange_rate_thb_to_lak) || 660,
                    show_qr: Boolean(nextShop.qr_image_data || nextShop.qr_lak_image_data),
                  }
                : prev
            );
          }}
          onProductsChanged={setProducts}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        unpaidCount={unpaidCount}
        onChange={(tab) => {
          if (tab === 'create' && !draft) {
            setDraft(makeEmptyDraft(shop, bills));
          }
          if (tab === 'history') {
            setSelectedHistoryBill(null);
          }
          setActiveTab(tab);
          window.scrollTo({ top: 0 });
        }}
      />
    </div>
  );
};
