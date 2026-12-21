export type Currency = 'THB' | 'LAK';

export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export type PeriodFilter = 'today' | 'month' | 'year' | 'custom_date' | 'custom_month' | 'all';

export type AppTab = 'home' | 'create' | 'history' | 'settings';

export interface Shop {
  id: string;
  owner_id: string;
  name: string;
  phone: string;
  address: string;
  default_currency: Currency;
  exchange_rate_thb_to_lak: number;
  qr_image_data: string;
  qr_label: string;
  qr_lak_image_data: string;
  qr_lak_label: string;
  bill_prefix: string;
  gdrive_webhook_url: string;
  gdrive_secret: string;
  gdrive_root_folder: string;
  gdrive_auto_upload: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  shop_id: string;
  name: string;
  category: string;
  unit: string;
  price_thb: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Bill {
  id: string;
  shop_id: string;
  bill_no: string;
  bill_date: string; // YYYY-MM-DD
  customer_name: string;
  customer_phone: string;
  customer_location: string;
  currency: Currency;
  exchange_rate: number;
  show_lak_conversion: boolean;
  subtotal: number;
  delivery_fee: number;
  discount: number;
  total_amount: number;
  payment_status: PaymentStatus;
  paid_amount: number;
  remaining_amount: number;
  show_qr: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string | null;
  item_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  sort_order: number;
}

export interface BillWithItems extends Bill {
  bill_items: BillItem[];
}

export interface DraftItem {
  localId: string;
  product_id: string | null;
  item_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  base_price_thb?: number;
}

export interface DraftBill {
  id?: string; // present when editing an existing saved bill
  created_at?: string;
  bill_no: string;
  bill_date: string;
  customer_name: string;
  customer_phone: string;
  customer_location: string;
  currency: Currency;
  exchange_rate: number;
  show_lak_conversion: boolean;
  items: DraftItem[];
  delivery_fee: number;
  discount: number;
  payment_status: PaymentStatus;
  paid_amount: number;
  show_qr: boolean;
  notes: string;
}

export const PRODUCT_CATEGORIES = [
  'ເສົາປູນ',
  'ປອກສ້າງ',
  'ດິນບ໋ອກ/ທໍ່',
  'ຊີມັງ/ຫີນ-ຊາຍ',
  'ເຫຼັກ',
  'ອື່ນໆ',
] as const;

export const COMMON_UNITS = [
  'ຕົ້ນ',
  'ປອກ',
  'ຝາ',
  'ກ້ອນ',
  'ທ່ອນ',
  'ຖົງ',
  'ຄິວ',
  'ເສັ້ນ',
  'ແຜ່ນ',
  'ລົດ',
  'ຖ້ຽວ',
  'ອັນ',
] as const;
