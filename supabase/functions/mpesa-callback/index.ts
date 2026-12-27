import { checkPayment } from '../_shared/payment-status.ts';
import { handleOptions, jsonResponse } from '../_shared/http.ts';
import { createServiceClient } from '../_shared/supabase.ts';

function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let mismatch = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    mismatch |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return mismatch === 0;
}

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const expectedSecret = Deno.env.get('DARAJA_CALLBACK_SECRET');
    const receivedSecret = new URL(request.url).pathname.split('/').filter(Boolean).at(-1) ?? '';
    if (!expectedSecret || !constantTimeEqual(receivedSecret, expectedSecret)) {
      return jsonResponse({ error: 'Not found.' }, 404);
    }

    const callback = await request.json() as {
      Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number; ResultDesc?: string } };
    };
    const stkCallback = callback.Body?.stkCallback;
    const checkoutRequestId = stkCallback?.CheckoutRequestID;
    if (!checkoutRequestId) return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });

    const supabase = createServiceClient();
    const { data: payment, error: findError } = await supabase
      .from('payments')
      .select('id, checkout_request_id')
      .eq('checkout_request_id', checkoutRequestId)
      .maybeSingle();
    if (findError) throw new Error(`Could not find payment: ${findError.message}`);
    if (!payment) return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });

    const { error: callbackError } = await supabase
      .from('payments')
      .update({ raw_callback: callback, callback_received_at: new Date().toISOString() })
      .eq('id', payment.id);
    if (callbackError) throw new Error(`Could not store callback: ${callbackError.message}`);

    const { data: savedPayment, error: savedError } = await supabase
      .from('payments')
      .select('id, checkout_request_id, raw_callback')
      .eq('id', payment.id)
      .single();
    if (savedError) throw new Error(`Could not reload payment: ${savedError.message}`);

    const checkedStatus = await checkPayment(supabase, savedPayment);
    if (checkedStatus === 'pending' && stkCallback?.ResultCode === 1032) {
      await supabase.from('payments').update({ status: 'CANCELLED' }).eq('id', payment.id);
    } else if (checkedStatus === 'pending' && stkCallback?.ResultCode === 1037) {
      await supabase.from('payments').update({ status: 'TIMEOUT' }).eq('id', payment.id);
    }

    return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    console.error('mpesa-callback failed:', error);
    return jsonResponse({ ResultCode: 0, ResultDesc: 'Callback recorded for processing' });
  }
});
