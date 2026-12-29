import { handleOptions, jsonResponse } from '../_shared/http.ts';
import { createServiceClient } from '../_shared/supabase.ts';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function maskPhone(phone: string): string {
  const nationalPhone = phone.startsWith('254') ? `0${phone.slice(3)}` : phone;
  if (nationalPhone.length < 7) return '••••';
  return `${nationalPhone.slice(0, 4)} ••• ${nationalPhone.slice(-3)}`;
}

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const { orderId } = await request.json() as { orderId?: string };
    if (!orderId || !uuidPattern.test(orderId)) {
      return jsonResponse({ error: 'A valid order ID is required.' }, 400);
    }

    const supabase = createServiceClient();
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, order_no, customer_name, phone, status, total_kes, needs_swap, pickup_code, created_at, expires_at, paid_at')
      .eq('id', orderId)
      .maybeSingle();

    if (orderError) throw new Error(`Could not load order: ${orderError.message}`);
    if (!order) return jsonResponse({ error: 'Order not found.' }, 404);

    const [{ data: items, error: itemsError }, { data: payment, error: paymentError }] = await Promise.all([
      supabase
        .from('order_items')
        .select('menu_item_id, name_snapshot, unit_price_kes, qty')
        .eq('order_id', orderId)
        .order('name_snapshot'),
      supabase
        .from('payments')
        .select('status, result_desc, created_at')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (itemsError) throw new Error(`Could not load order items: ${itemsError.message}`);
    if (paymentError) throw new Error(`Could not load payment status: ${paymentError.message}`);

    const codeIsVisible = ['PAID', 'PREPARING', 'READY'].includes(order.status);
    const { phone, ...publicOrder } = order;
    return jsonResponse({
      order: {
        ...publicOrder,
        maskedPhone: maskPhone(phone),
        pickup_code: codeIsVisible ? order.pickup_code : null,
        items: (items ?? []).map((item) => ({
          itemId: item.menu_item_id,
          name: item.name_snapshot,
          quantity: item.qty,
          unitPrice: item.unit_price_kes,
        })),
        latestPayment: payment,
      },
    });
  } catch (error) {
    console.error('get-order failed:', error);
    return jsonResponse({ error: 'Could not load this order.' }, 500);
  }
});
