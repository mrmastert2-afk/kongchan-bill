import { supabase } from './supabase';
import { calculateLineTotal } from './billing';
import { normalizeLaoPhone } from './phone';
import type { BillWithItems, DraftBill, PaymentStatus, Product, Shop } from '../types';

export async function initializeAndLoadShop(): Promise<Shop> {
  const { data, error } = await supabase.rpc('initialize_shop_for_user');
  if (error) throw new Error(error.message || 'ໂຫຼດຂໍ້ມູນຮ້ານບໍ່ສຳເລັດ');
  return normalizeShop(data as Shop);
}

// Phones are text. Older saved values may have lost their leading 0, so put it back on load.
function normalizeShop(shop: Shop): Shop {
  return { ...shop, phone: normalizeLaoPhone(shop.phone) };
}

export async function updateShop(
  shopId: string,
  patch: Partial<
    Pick<
      Shop,
      | 'name'
      | 'phone'
      | 'address'
      | 'default_currency'
      | 'exchange_rate_thb_to_lak'
      | 'qr_image_data'
      | 'qr_label'
      | 'qr_lak_image_data'
      | 'qr_lak_label'
      | 'bill_prefix'
      | 'gdrive_webhook_url'
      | 'gdrive_secret'
      | 'gdrive_root_folder'
      | 'gdrive_auto_upload'
    >
  >
): Promise<Shop> {
  const cleanPatch =
    patch.phone === undefined ? patch : { ...patch, phone: normalizeLaoPhone(patch.phone) };
  const { data, error } = await supabase
    .from('shops')
    .update(cleanPatch)
    .eq('id', shopId)
    .select()
    .single();
  if (error) throw new Error(error.message || 'ບັນທຶກຂໍ້ມູນຮ້ານບໍ່ສຳເລັດ');
  return normalizeShop(data as Shop);
}

export async function fetchProducts(shopId: string): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('shop_id', shopId)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message || 'ໂຫຼດລາຍການສິນຄ້າບໍ່ສຳເລັດ');
  return (data || []) as Product[];
}

export async function createProduct(
  shopId: string,
  input: { name: string; category: string; unit: string; price_thb: number; sort_order: number }
): Promise<Product> {
  const { data, error } = await supabase
    .from('products')
    .insert({
      shop_id: shopId,
      name: input.name.trim(),
      category: input.category.trim() || 'ອື່ນໆ',
      unit: input.unit.trim() || 'ອັນ',
      price_thb: Math.max(0, Number(input.price_thb) || 0),
      sort_order: input.sort_order,
      is_active: true,
    })
    .select()
    .single();
  if (error) throw new Error(error.message || 'ເພີ່ມສິນຄ້າບໍ່ສຳເລັດ');
  return data as Product;
}

export async function updateProduct(
  productId: string,
  input: { name: string; category: string; unit: string; price_thb: number }
): Promise<Product> {
  const { data, error } = await supabase
    .from('products')
    .update({
      name: input.name.trim(),
      category: input.category.trim() || 'ອື່ນໆ',
      unit: input.unit.trim() || 'ອັນ',
      price_thb: Math.max(0, Number(input.price_thb) || 0),
    })
    .eq('id', productId)
    .select()
    .single();
  if (error) throw new Error(error.message || 'ແກ້ໄຂສິນຄ້າບໍ່ສຳເລັດ');
  return data as Product;
}

export async function deleteProduct(productId: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) throw new Error(error.message || 'ລຶບສິນຄ້າບໍ່ສຳເລັດ');
}

export async function fetchBillsWithItems(shopId: string): Promise<BillWithItems[]> {
  const { data, error } = await supabase
    .from('bills')
    .select('*, bill_items(*)')
    .eq('shop_id', shopId)
    .order('bill_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message || 'ໂຫຼດປະຫວັດບິນບໍ່ສຳເລັດ');
  const rows = (data || []) as BillWithItems[];
  return rows.map((b) => ({
    ...b,
    bill_items: [...(b.bill_items || [])].sort((a, c) => a.sort_order - c.sort_order),
  }));
}

export async function saveBillWithItems(
  shopId: string,
  draft: DraftBill,
  totals: {
    subtotal: number;
    deliveryFee: number;
    discount: number;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
  }
): Promise<BillWithItems> {
  const billPayload = {
    shop_id: shopId,
    bill_no: draft.bill_no,
    bill_date: draft.bill_date,
    customer_name: draft.customer_name.trim(),
    customer_phone: draft.customer_phone.trim(),
    customer_location: draft.customer_location.trim(),
    currency: draft.currency,
    exchange_rate: Number(draft.exchange_rate) || 660,
    show_lak_conversion: draft.show_lak_conversion,
    subtotal: totals.subtotal,
    delivery_fee: totals.deliveryFee,
    discount: totals.discount,
    total_amount: totals.totalAmount,
    payment_status: draft.payment_status,
    paid_amount: totals.paidAmount,
    remaining_amount: totals.remainingAmount,
    show_qr: draft.show_qr,
    notes: draft.notes.trim(),
  };

  let savedBillId = draft.id;

  if (savedBillId) {
    const { data, error } = await supabase
      .from('bills')
      .update(billPayload)
      .eq('id', savedBillId)
      .select()
      .single();
    if (error) throw new Error(error.message || 'ອັບເດດບິນບໍ່ສຳເລັດ');
    savedBillId = data.id;
    const { error: delErr } = await supabase.from('bill_items').delete().eq('bill_id', savedBillId);
    if (delErr) throw new Error(delErr.message || 'ອັບເດດລາຍການສິນຄ້າບໍ່ສຳເລັດ');
  } else {
    const { data, error } = await supabase
      .from('bills')
      .insert(billPayload)
      .select()
      .single();
    if (error) throw new Error(error.message || 'ບັນທຶກບິນບໍ່ສຳເລັດ');
    savedBillId = data.id;
  }

  const itemRows = draft.items.map((it, idx) => ({
    bill_id: savedBillId!,
    product_id: it.product_id,
    item_name: it.item_name.trim(),
    unit: it.unit.trim() || 'ອັນ',
    quantity: Number(it.quantity) || 1,
    unit_price: Number(it.unit_price) || 0,
    line_total: calculateLineTotal(it.quantity, it.unit_price),
    sort_order: idx,
  }));

  if (itemRows.length > 0) {
    const { error: itemsErr } = await supabase.from('bill_items').insert(itemRows);
    if (itemsErr) throw new Error(itemsErr.message || 'ບັນທຶກລາຍການໃນບິນບໍ່ສຳເລັດ');
  }

  const { data: full, error: fetchErr } = await supabase
    .from('bills')
    .select('*, bill_items(*)')
    .eq('id', savedBillId)
    .single();
  if (fetchErr) throw new Error(fetchErr.message || 'ໂຫຼດບິນທີ່ບັນທຶກແລ້ວບໍ່ສຳເລັດ');

  const result = full as BillWithItems;
  result.bill_items = [...(result.bill_items || [])].sort((a, b) => a.sort_order - b.sort_order);
  return result;
}

export async function updateBillPayment(
  billId: string,
  payment_status: PaymentStatus,
  totalAmount: number,
  paidAmountInput: number
): Promise<BillWithItems> {
  const paid =
    payment_status === 'paid'
      ? totalAmount
      : payment_status === 'unpaid'
        ? 0
        : Math.min(totalAmount, Math.max(0, paidAmountInput));
  const remaining = Math.max(0, totalAmount - paid);

  const { data, error } = await supabase
    .from('bills')
    .update({
      payment_status,
      paid_amount: paid,
      remaining_amount: remaining,
    })
    .eq('id', billId)
    .select('*, bill_items(*)')
    .single();
  if (error) throw new Error(error.message || 'ອັບເດດສະຖານະບິນບໍ່ສຳເລັດ');
  const result = data as BillWithItems;
  result.bill_items = [...(result.bill_items || [])].sort((a, b) => a.sort_order - b.sort_order);
  return result;
}

export async function deleteBill(billId: string): Promise<void> {
  const { error } = await supabase.from('bills').delete().eq('id', billId);
  if (error) throw new Error(error.message || 'ລຶບບິນບໍ່ສຳເລັດ');
}
