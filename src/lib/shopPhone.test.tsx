import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Shop } from '../types';

const savedShop = {
  id: 'shop-1',
  owner_id: 'user-1',
  name: 'ຮ້ານກອງຈັນ ຈຳໜ່າຍວັດສະດຸກໍ່ສ້າງ',
  phone: '2055988559 / 2059688455', // as stored today: the leading 0s are gone
  address: '',
  default_currency: 'THB',
  exchange_rate_thb_to_lak: 660,
  qr_image_data: '',
  qr_label: '',
  qr_lak_image_data: '',
  qr_lak_label: '',
  bill_prefix: 'B',
  gdrive_webhook_url: '',
  gdrive_secret: '',
  gdrive_root_folder: '',
  gdrive_auto_upload: false,
  created_at: '',
  updated_at: '',
} as Shop;

const updateSpy = vi.fn();

vi.mock('./supabase', () => ({
  supabase: {
    rpc: async () => ({ data: savedShop, error: null }),
    from: () => ({
      update: (patch: Partial<Shop>) => {
        updateSpy(patch);
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({ data: { ...savedShop, ...patch }, error: null }),
            }),
          }),
        };
      },
    }),
  },
}));

describe('shop phone on bills', () => {
  it('shows the shop phone with its leading 0 on a new bill', async () => {
    const { initializeAndLoadShop } = await import('./api');
    const { BillReceiptCard } = await import('../components/BillReceiptCard');
    const shop = await initializeAndLoadShop();
    expect(shop.phone).toBe('02055988559 / 02059688455');

    const html = renderToStaticMarkup(
      <BillReceiptCard
        shop={shop}
        receipt={{
          bill_no: 'B-202612-020',
          bill_date: '2026-12-28',
          customer_name: 'ທົດສອບ',
          customer_phone: '02055551111',
          customer_location: '',
          currency: 'THB',
          exchange_rate: 660,
          show_lak_conversion: false,
          items: [{ item_name: 'ປູນແດງ', unit: 'ຖົງ', quantity: 1, unit_price: 160, line_total: 160 }],
          subtotal: 160,
          delivery_fee: 0,
          discount: 0,
          total_amount: 160,
          payment_status: 'paid',
          paid_amount: 160,
          remaining_amount: 0,
          show_qr: false,
          notes: '',
        }}
      />
    );
    expect(html).toContain('ໂທ: 02055988559 / 02059688455');
    expect(html).toContain('02055551111');
  });

  it('saves the phone with its leading 0', async () => {
    const { updateShop } = await import('./api');
    const updated = await updateShop('shop-1', { phone: '2055988559 / 2059688455' });
    expect(updateSpy).toHaveBeenCalledWith({ phone: '02055988559 / 02059688455' });
    expect(updated.phone).toBe('02055988559 / 02059688455');
  });
});
