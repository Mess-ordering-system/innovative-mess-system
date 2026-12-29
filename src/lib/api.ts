import type { MenuCategory, MenuItem } from '../types';
import { getSupabaseClient } from './supabase';
import { normalizeMpesaPhone } from '../utils/format';

export type StaffInviteRole = 'kitchen' | 'admin';

export interface InviteStaffInput {
  email: string;
  fullName?: string;
  role: StaffInviteRole;
}

export interface StaffInviteResult {
  ok: true;
  userId: string;
  email: string;
  role: StaffInviteRole;
}

export interface StartOrderInput {
  customerName?: string;
  phone: string;
  idempotencyKey?: string;
  items?: Array<{ menu_item_id: string; quantity: number }>;
  orderId?: string;
}

export interface StartedOrder {
  orderId: string;
  orderNo: string;
  expiresAt: string;
  promptCreatedAt: string;
  paymentStatus: 'INITIATED' | 'FAILED' | 'SUCCESS';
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
  is_active: boolean;
}

export interface MenuItemInput {
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  initialStock: number;
  isAvailable: boolean;
  imageUrl: string;
  soldOut?: boolean;
}

export interface AdminOrderRow {
  id: string;
  orderNo: string;
  status: string;
  displayStatus: string;
  totalKes: number;
  mpesaReceipt: string | null;
  createdAt: string;
}

export interface AdminPaymentRow {
  id: string;
  orderNo: string;
  customerName: string;
  phoneMasked: string;
  mpesaRef: string;
  amount: number;
  status: 'Pending' | 'Confirmed' | 'Failed';
  createdAt: string;
}

export interface StaffDirectoryEntry {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF';
  isActive: boolean;
}

const menuSelect =
  'id, name, description, image_url, category, price_kes, stock_qty, sold_out, is_active';

function mapMenuItem(row: MenuItemRow): MenuItem {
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
    availableStock: row.sold_out ? 0 : row.stock_qty ?? Number.MAX_SAFE_INTEGER,
    stockTracked: row.stock_qty !== null,
    soldOut: row.sold_out,
    isAvailable: row.is_active,
    imageUrl: row.image_url ?? menuImages[row.name] ?? menuImages.Githeri,
  };
}

function toDatabaseCategory(category: MenuCategory): string {
  switch (category) {
    case 'Mains':
      return 'lunch';
    case 'Breads & Snacks':
      return 'snack';
    case 'Drinks':
      return 'drink';
    default:
      throw new Error(`Unsupported menu category "${category}".`);
  }
}

function toMenuRow(input: MenuItemInput) {
  const name = input.name.trim();
  if (!name) throw new Error('Dish name is required.');
  if (!Number.isInteger(input.price) || input.price < 0) {
    throw new Error('Dish price must be a non-negative whole number.');
  }
  if (!Number.isInteger(input.initialStock) || input.initialStock < 0) {
    throw new Error('Daily stock must be a non-negative whole number.');
  }

  return {
    name,
    category: toDatabaseCategory(input.category),
    description: input.description.trim(),
    price_kes: input.price,
    stock_qty: input.initialStock,
    sold_out: input.soldOut ?? false,
    is_active: input.isAvailable,
    image_url: input.imageUrl.trim() || null,
  };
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

async function loadMenuItems(activeOnly: boolean): Promise<MenuItem[]> {
  let query = getSupabaseClient()
    .from('menu_items')
    .select(menuSelect)
    .order('name');
  if (activeOnly) query = query.eq('is_active', true);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load the menu: ${error.message}`);

  return (data as MenuItemRow[]).map(mapMenuItem);
}

export function fetchMenuItems(): Promise<MenuItem[]> {
  return loadMenuItems(true);
}

export function fetchAdminMenuItems(): Promise<MenuItem[]> {
  return loadMenuItems(false);
}

export async function createMenuItem(input: MenuItemInput): Promise<MenuItem> {
  const { data, error } = await getSupabaseClient()
    .from('menu_items')
    .insert(toMenuRow(input))
    .select(menuSelect)
    .single();
  if (error) throw new Error(`Could not add the dish: ${error.message}`);
  return mapMenuItem(data as MenuItemRow);
}

export async function updateMenuItem(itemId: string, input: MenuItemInput): Promise<MenuItem> {
  const { data, error } = await getSupabaseClient()
    .from('menu_items')
    .update(toMenuRow(input))
    .eq('id', itemId)
    .select(menuSelect)
    .single();
  if (error) throw new Error(`Could not save the dish: ${error.message}`);
  return mapMenuItem(data as MenuItemRow);
}

export async function archiveMenuItem(itemId: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('menu_items')
    .update({ is_active: false })
    .eq('id', itemId);
  if (error) throw new Error(`Could not archive the dish: ${error.message}`);
}

export async function fetchAdminOrders(limit = 100): Promise<AdminOrderRow[]> {
  const supabase = getSupabaseClient();
  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select('id, order_no, status, total_kes, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (ordersError) throw new Error(`Could not load recent orders: ${ordersError.message}`);
  if (!orders?.length) return [];

  const orderIds = orders.map((order) => order.id);
  const { data: payments, error: paymentsError } = await supabase
    .from('payments')
    .select('order_id, status, mpesa_receipt, created_at')
    .in('order_id', orderIds)
    .order('created_at', { ascending: false });
  if (paymentsError) throw new Error(`Could not load order payment details: ${paymentsError.message}`);

  const latestPayment = new Map<string, { status: string; receipt: string | null }>();
  for (const payment of payments ?? []) {
    if (!latestPayment.has(payment.order_id)) {
      latestPayment.set(payment.order_id, {
        status: payment.status,
        receipt: payment.mpesa_receipt,
      });
    }
  }

  return orders.map((order) => {
    const payment = latestPayment.get(order.id);
    const displayStatus =
      order.status === 'PENDING_PAYMENT' &&
      payment &&
      ['FAILED', 'CANCELLED', 'TIMEOUT'].includes(payment.status)
        ? 'FAILED'
        : order.status;
    return {
      id: order.id,
      orderNo: order.order_no,
      status: order.status,
      displayStatus,
      totalKes: order.total_kes,
      mpesaReceipt: payment?.receipt ?? null,
      createdAt: order.created_at,
    };
  });
}

export async function fetchAdminPayments(limit = 100): Promise<AdminPaymentRow[]> {
  const supabase = getSupabaseClient();
  const { data: payments, error: paymentsError } = await supabase
    .from('payments')
    .select('id, order_id, amount_kes, phone, status, mpesa_receipt, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (paymentsError) throw new Error(`Could not load payments: ${paymentsError.message}`);
  if (!payments?.length) return [];

  const orderIds = [...new Set(payments.map((payment) => payment.order_id))];
  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select('id, order_no, customer_name')
    .in('id', orderIds);
  if (ordersError) throw new Error(`Could not load payment order details: ${ordersError.message}`);

  const orderById = new Map((orders ?? []).map((order) => [order.id, order]));
  return payments.map((payment) => {
    const digits = payment.phone.replace(/\D/g, '');
    const order = orderById.get(payment.order_id);
    const status =
      payment.status === 'SUCCESS'
        ? 'Confirmed'
        : payment.status === 'INITIATED'
          ? 'Pending'
          : 'Failed';
    return {
      id: payment.id,
      orderNo: order?.order_no ?? '—',
      customerName: order?.customer_name ?? '—',
      phoneMasked: digits.length >= 4 ? `••• ${digits.slice(-3)}` : '—',
      mpesaRef: payment.mpesa_receipt ?? '—',
      amount: payment.amount_kes,
      status,
      createdAt: payment.created_at,
    };
  });
}

async function invokeFunction<T>(
  name: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke(name, { body, headers });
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

export async function inviteStaff(input: InviteStaffInput): Promise<StaffInviteResult> {
  const supabase = getSupabaseClient();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Could not read the current session: ${error.message}`);
  if (!session?.access_token) throw new Error('Sign in as an admin before inviting staff.');

  return invokeFunction<StaffInviteResult>(
    'invite-staff',
    {
      email: input.email,
      fullName: input.fullName,
      role: input.role,
    },
    { Authorization: `Bearer ${session.access_token}` },
  );
}

export async function fetchStaffDirectory(): Promise<StaffDirectoryEntry[]> {
  const supabase = getSupabaseClient();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Could not read the current session: ${error.message}`);
  if (!session?.access_token) throw new Error('Sign in as an admin to view the staff directory.');
  const result = await invokeFunction<{ staff: StaffDirectoryEntry[] }>(
    'list-staff',
    {},
    { Authorization: `Bearer ${session.access_token}` },
  );
  return result.staff;
}

export function createOrder(input: StartOrderInput): Promise<StartedOrder> {
  const phone = normalizeMpesaPhone(input.phone);
  if (input.phone && !phone) {
    return Promise.reject(new Error('Enter a valid Kenyan phone number.'));
  }
  const { idempotencyKey, ...request } = input;
  return invokeFunction<StartedOrder>('create-order', {
    ...request,
    ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    phone: phone ?? input.phone,
  });
}

export async function fetchOrder(orderId: string): Promise<OrderStatusData> {
  const result = await invokeFunction<{ order: OrderStatusData }>('get-order', { orderId });
  return result.order;
}
