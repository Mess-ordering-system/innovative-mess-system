import type { MenuCategory, MenuItem } from '../types';
import { getSupabaseClient } from './supabase';
import { normalizeMpesaPhone } from '../utils/format';

export interface StartOrderInput {
  customerName?: string;
  phone: string;
  items?: Array<{ menu_item_id: string; quantity: number }>;
  orderId?: string;
}

export interface StartedOrder {
  orderId: string;
  orderNo: string;
  expiresAt: string;
  promptCreatedAt: string;
  paymentStatus: 'INITIATED' | 'FAILED';
  checkoutRequestId?: string | null;
  reused?: boolean;
  message?: string;
}

export interface OrderStatusData {
  id: string;
  order_no: string;
  customer_name: string;
  maskedPhone: string;
  status: 'PENDING_PAYMENT' | 'PAID' | 'PREPARING' | 'READY' | 'COLLECTED' | 'EXPIRED' | 'CANCELLED';
  total_kes: number;
  needs_swap: boolean;
  pickup_code: string | null;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  items: Array<{
    itemId: string;
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
  latestPayment: {
    status: 'INITIATED' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'TIMEOUT';
    result_desc: string | null;
    created_at: string;
  } | null;
}

interface MenuItemRow {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  category: string;
  price_kes: number;
  stock_qty: number | null;
  sold_out: boolean;
}

const categoryMap: Record<string, MenuCategory> = {
  breakfast: 'Mains',
  lunch: 'Mains',
  snack: 'Breads & Snacks',
  drink: 'Drinks',
};

const menuImages: Record<string, string> = {
  Githeri: '/assets/images/kenyan_githeri_1794905145815.jpg',
  'Rice & Beans': '/assets/images/kenyan_rice_beans_1794905145455.jpg',
  'Ugali & Beef': '/assets/images/kenyan_ugali_beef_1794905145807.jpg',
  'Ndengu (Green Grams)': '/assets/images/kenyan_ndengu_1794905146842.jpg',
  Chapati: '/assets/images/kenyan_chapati_1794905146933.jpg',
  'Mandazi (2 pcs)': '/assets/images/kenyan_mandazi_1794905146768.jpg',
  'Uji (Millet Porridge)': '/assets/images/kenyan_uji_porridge_1794905147724.jpg',
  'Kenyan Chai': '/assets/images/kenyan_chai_tea_1794905147857.jpg',
};

export async function fetchMenuItems(): Promise<MenuItem[]> {
  const { data, error } = await getSupabaseClient()
    .from('menu_items')
    .select('id, name, description, image_url, category, price_kes, stock_qty, sold_out')
    .eq('is_active', true)
    .order('name');

  if (error) throw new Error(`Could not load the menu: ${error.message}`);

  return (data as MenuItemRow[]).map((row) => {
    const category = categoryMap[row.category];
    if (!category) {
      throw new Error(`Unsupported menu category "${row.category}" for ${row.name}.`);
    }

    return {
      id: row.id,
      name: row.name,
      category,
      description: row.description,
      price: row.price_kes,
      initialStock: row.stock_qty ?? 0,
      soldCount: 0,
      availableStock: row.sold_out
        ? 0
        : row.stock_qty ?? Number.MAX_SAFE_INTEGER,
      stockTracked: row.stock_qty !== null,
      soldOut: row.sold_out,
      imageUrl: row.image_url ?? menuImages[row.name] ?? menuImages.Githeri,
    };
  });
}

async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke(name, { body });
  if (error) {
    if (error.context instanceof Response) {
      try {
        const payload = await error.context.json() as { error?: string };
        if (payload.error) throw new Error(payload.error);
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message !== 'Unexpected end of JSON input') {
          throw parseError;
        }
      }
    }
    throw new Error(`${name} request failed: ${error.message}`);
  }
  return data as T;
}

export function createOrder(input: StartOrderInput): Promise<StartedOrder> {
  const phone = normalizeMpesaPhone(input.phone);
  if (input.phone && !phone) {
    return Promise.reject(new Error('Enter a valid Kenyan phone number.'));
  }
  return invokeFunction<StartedOrder>('create-order', {
    ...input,
    phone: phone ?? input.phone,
  });
}

export async function fetchOrder(orderId: string): Promise<OrderStatusData> {
  const result = await invokeFunction<{ order: OrderStatusData }>('get-order', { orderId });
  return result.order;
}
