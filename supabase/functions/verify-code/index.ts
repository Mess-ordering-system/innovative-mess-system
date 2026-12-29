import { handleOptions, jsonResponse } from '../_shared/http.ts';
import { createServiceClient, getOptionalUserId } from '../_shared/supabase.ts';

const pickupCodePattern = /^[A-HJ-NP-Z2-9]{5}$/;
const activeOrderStatuses = ['PAID', 'PREPARING', 'READY'];

interface VerifyCodeRequest {
  action?: string;
  pickupCode?: string;
  pickup_code?: string;
  code?: string;
}

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    let actorId: string | null;
    try {
      actorId = await getOptionalUserId(request);
    } catch (error) {
      if (error instanceof Error && (
        error.message === 'Invalid authorization header.' ||
        error.message === 'Invalid user session.'
      )) {
        return jsonResponse({ error: 'Authentication required.' }, 401);
      }
      throw error;
    }
    if (!actorId) return jsonResponse({ error: 'Authentication required.' }, 401);

    const supabase = createServiceClient();
    const { data: staff, error: staffError } = await supabase
      .from('staff_users')
      .select('role, is_active')
      .eq('id', actorId)
      .maybeSingle();
    if (staffError) throw new Error(`Could not verify staff access: ${staffError.message}`);
    if (!staff?.is_active || !['STAFF', 'ADMIN'].includes(staff.role)) {
      return jsonResponse({ error: 'Only active staff can use pickup codes.' }, 403);
    }

    let body: VerifyCodeRequest;
    try {
      body = await request.json() as VerifyCodeRequest;
    } catch {
      return jsonResponse({ error: 'A JSON request body is required.' }, 400);
    }

    const action = body.action ?? 'lookup';
    const code = (body.pickupCode ?? body.pickup_code ?? body.code ?? '').trim().toUpperCase();
    if (!pickupCodePattern.test(code)) {
      return jsonResponse({ error: 'Enter a valid 5-character pickup code.' }, 400);
    }
    if (!['lookup', 'hand_over', 'collect'].includes(action)) {
      return jsonResponse({ error: 'Unsupported pickup-code action.' }, 400);
    }

    if (action === 'hand_over' || action === 'collect') {
      const { data: order, error: collectError } = await supabase.rpc('collect_order_by_code', {
        p_pickup_code: code,
        p_actor_id: actorId,
      });
      if (collectError) throw new Error(`Could not collect order: ${collectError.message}`);
      if (!order) return jsonResponse({ error: 'Order not found or pickup code already used.' }, 404);
      return jsonResponse({ order, collected: true });
    }

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, customer_name, order_no, status')
      .eq('pickup_code', code)
      .in('status', activeOrderStatuses)
      .maybeSingle();
    if (orderError) throw new Error(`Could not find order: ${orderError.message}`);
    if (!order) return jsonResponse({ error: 'Order not found or pickup code already used.' }, 404);

    const { data: items, error: itemsError } = await supabase
      .from('order_items')
      .select('name_snapshot, unit_price_kes, qty')
      .eq('order_id', order.id)
      .order('name_snapshot');
    if (itemsError) throw new Error(`Could not load order items: ${itemsError.message}`);

    return jsonResponse({
      order: {
        ...order,
        items: (items ?? []).map((item) => ({
          name: item.name_snapshot,
          quantity: item.qty,
          unit_price_kes: item.unit_price_kes,
        })),
      },
    });
  } catch (error) {
    console.error('verify-code failed:', error);
    return jsonResponse({ error: 'Could not verify this pickup code.' }, 500);
  }
});
