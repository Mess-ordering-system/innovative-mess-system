import { handleOptions, jsonResponse } from '../_shared/http.ts';
import { startStkPush } from '../_shared/daraja.ts';
import { createServiceClient, getOptionalUserId } from '../_shared/supabase.ts';
import { normalizeMpesaPhone } from '../_shared/phone.ts';

interface CreateOrderRequest {
  orderId?: string;
  customerName?: string;
  phone?: string;
  items?: Array<{ menu_item_id: string; quantity: number }>;
  idempotency_key?: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const body = await request.json() as CreateOrderRequest;
    const requestStartedAt = performance.now();
    if (body.orderId && !uuidPattern.test(body.orderId)) {
      return jsonResponse({ error: 'A valid order ID is required.' }, 400);
    }
    if (body.idempotency_key !== undefined && !uuidPattern.test(body.idempotency_key)) {
      return jsonResponse({ error: 'A valid checkout idempotency key is required.' }, 400);
    }
    if (!body.orderId && !body.idempotency_key) {
      return jsonResponse({ error: 'A checkout idempotency key is required.' }, 400);
    }
    let phone = normalizeMpesaPhone(body.phone ?? '');
    const supabase = createServiceClient();
    if (!phone && body.orderId) {
      const { data: order, error: orderError } = await supabase
        .from('orders')
        .select('phone')
        .eq('id', body.orderId)
        .maybeSingle();
      if (orderError) throw new Error(`Could not load order phone: ${orderError.message}`);
      phone = normalizeMpesaPhone(order?.phone ?? '');
    }
    if (!phone) {
      return jsonResponse({ error: 'Enter a valid Kenyan phone number.' }, 400);
    }

    const userId = await getOptionalUserId(request);
    const prepareStartedAt = performance.now();
    const { data: prepared, error: prepareError } = body.idempotency_key
      ? await supabase.rpc('begin_order_payment_idempotent', {
          p_idempotency_key: body.idempotency_key,
          p_order_id: body.orderId ?? null,
          p_customer_name: body.customerName ?? null,
          p_phone: phone,
          p_items: body.items ?? null,
          p_customer_id: userId,
          p_user_id: userId,
        })
      : await supabase.rpc('begin_order_payment_with_user', {
          p_order_id: body.orderId ?? null,
          p_customer_name: body.customerName ?? null,
          p_phone: phone,
          p_items: body.items ?? null,
          p_customer_id: userId,
          p_user_id: userId,
        });
    console.info('create-order database preparation completed:', {
      durationMs: Math.round(performance.now() - prepareStartedAt),
    });

    if (prepareError) {
      const message = prepareError.message;
      if (message.includes('PROMPT_RATE_LIMIT')) {
        return jsonResponse({ error: 'Too many payment prompts. Please wait a few minutes before trying again.' }, 429);
      }
      if (message.includes('ITEM_UNAVAILABLE') || message.includes('ITEM_OUTSIDE_SERVING_HOURS') || message.includes('INSUFFICIENT_STOCK')) {
        return jsonResponse({ error: 'One or more items are no longer available. Refresh the menu and try again.' }, 409);
      }
      if (message.includes('ORDER_NOT_RETRYABLE')) {
        return jsonResponse({ error: 'This order can no longer receive another payment prompt.' }, 409);
      }
      if (message.includes('IDEMPOTENCY_KEY_MISMATCH')) {
        return jsonResponse({ error: 'This checkout key is already associated with different order details.' }, 409);
      }
      if (message.includes('INVALID_PHONE') || message.includes('INVALID_ORDER')) {
        return jsonResponse({ error: 'Check the order details and try again.' }, 400);
      }
      console.error('Could not prepare payment attempt:', message);
      return jsonResponse({ error: 'Could not create the order. Please try again.' }, 500);
    }

    const orderId = String(prepared.order_id);
    const paymentId = String(prepared.payment_id);
    if (prepared.reused === true) {
      console.info('Reusing checkout idempotency payment; skipping duplicate STK Push:', {
        orderId,
        paymentId,
      });
      const paymentStatus = String(prepared.payment_status ?? 'INITIATED');
      const mappedPaymentStatus = paymentStatus === 'SUCCESS'
        ? 'SUCCESS'
        : paymentStatus === 'INITIATED'
          ? 'INITIATED'
          : 'FAILED';
      return jsonResponse({
        orderId,
        orderNo: prepared.order_no,
        expiresAt: prepared.expires_at,
        promptCreatedAt: prepared.prompt_created_at,
        paymentStatus: mappedPaymentStatus,
        checkoutRequestId: prepared.checkout_request_id ?? null,
        reused: true,
        message: prepared.payment_result_desc ?? undefined,
      });
    }

    try {
      const darajaStartedAt = performance.now();
      const push = await startStkPush({
        phone,
        amountKes: Number(prepared.total_kes),
        orderNo: String(prepared.order_no),
      });
      console.info('create-order Daraja STK request completed:', {
        durationMs: Math.round(performance.now() - darajaStartedAt),
        totalElapsedMs: Math.round(performance.now() - requestStartedAt),
      });
      const { error: saveError } = await supabase
        .from('payments')
        .update({
          checkout_request_id: push.checkoutRequestId,
          merchant_request_id: push.merchantRequestId,
        })
        .eq('id', paymentId);
      if (saveError) {
        console.error('Daraja accepted the STK push but saving its request ID failed:', saveError.message);
        return jsonResponse({
          orderId,
          orderNo: prepared.order_no,
          expiresAt: prepared.expires_at,
          promptCreatedAt: prepared.prompt_created_at,
          paymentStatus: 'FAILED',
          message: 'We could not confirm the phone prompt. Check the order status before retrying.',
        });
      }

      return jsonResponse({
        orderId,
        orderNo: prepared.order_no,
        expiresAt: prepared.expires_at,
        promptCreatedAt: prepared.prompt_created_at,
        paymentStatus: 'INITIATED',
        checkoutRequestId: push.checkoutRequestId,
        reused: false,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown Daraja error.';
      const missingSecret = errorMessage.match(/Missing required secret: ([A-Z_]+)/)?.[1];
      const safeMessage = missingSecret
        ? `Payment service is not configured: set the ${missingSecret} Edge Function secret.`
        : errorMessage.includes('DARAJA_ENV')
          ? errorMessage
          : errorMessage.includes('Daraja rejected') || errorMessage.includes('Daraja OAuth')
            ? `Safaricom rejected the M-Pesa request. Check the ${Deno.env.get('DARAJA_ENV') ?? 'sandbox'} credentials and shortcode.`
            : 'Could not start the M-Pesa prompt. Please try again.';
      const { error: updateError } = await supabase
        .from('payments')
        .update({ status: 'FAILED', result_desc: safeMessage })
        .eq('id', paymentId);
      if (updateError) {
        console.error('Could not record failed STK push:', updateError.message);
      }
      console.error('STK Push attempt failed:', {
        category: missingSecret ? 'missing-secret' : errorMessage.includes('Daraja rejected') ? 'safaricom-rejected' : 'request-failed',
      });

      return jsonResponse({
        orderId,
        orderNo: prepared.order_no,
        expiresAt: prepared.expires_at,
        promptCreatedAt: prepared.prompt_created_at,
        paymentStatus: 'FAILED',
        error: safeMessage,
        message: safeMessage,
      });
    }
  } catch (error) {
    console.error('create-order failed:', error);
    return jsonResponse({ error: 'Could not create the order.' }, 500);
  }
});
