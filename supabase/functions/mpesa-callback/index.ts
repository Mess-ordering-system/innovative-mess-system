import { checkPayment } from '../_shared/payment-status.ts';
import { handleOptions, jsonResponse } from '../_shared/http.ts';
import { createServiceClient } from '../_shared/supabase.ts';
import { confirmPaid } from '../_shared/confirm-paid.ts';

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
    const expectedSecret = Deno.env.get('DARAJA_CALLBACK_SECRET') ?? Deno.env.get('CALLBACK_SECRET');
    const receivedSecret = new URL(request.url).pathname.split('/').filter(Boolean).at(-1) ?? '';
    if (!expectedSecret || !constantTimeEqual(receivedSecret, expectedSecret)) {
      return jsonResponse({ error: 'Not found.' }, 404);
    }

    const callback = await request.json() as {
      Body?: {
        stkCallback?: {
          CheckoutRequestID?: string;
          ResultCode?: number;
          ResultDesc?: string;
          CallbackMetadata?: { Item?: Array<{ Name?: string; Value?: unknown }> };
        };
      };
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

    if (stkCallback?.ResultCode === 0) {
      const receiptValue = stkCallback.CallbackMetadata?.Item?.find(
        (item) => item.Name === 'MpesaReceiptNumber'
      )?.Value;
      const receipt = typeof receiptValue === 'string' ? receiptValue.trim() : null;
      if (!receipt) {
        throw new Error('Successful M-Pesa callback omitted MpesaReceiptNumber.');
      }

      if (Deno.env.get('DARAJA_ENV') !== 'production') {
        try {
          const confirmation = await confirmPaid(supabase, {
            paymentId: payment.id,
            receipt,
            resultCode: 0,
            resultDescription: stkCallback.ResultDesc ?? 'Payment confirmed by M-Pesa.',
          });
          console.info('Sandbox payment callback confirmed:', {
            paymentId: payment.id,
            orderId: confirmation.order_id,
            status: confirmation.status,
            idempotent: confirmation.idempotent,
          });
          return jsonResponse({
            ResultCode: 0,
            ResultDesc: 'Accepted',
            orderId: confirmation.order_id,
            status: confirmation.status,
          });
        } catch (error) {
          console.error('Sandbox confirm_paid failed:', {
            paymentId: payment.id,
            checkoutRequestId,
            error: error instanceof Error ? error.message : 'Unknown confirmation error.',
          });
          throw error;
        }
      }

      const verificationResult = await checkPayment(supabase, savedPayment);
      if (verificationResult !== 'success') {
        console.warn('Production payment callback awaits successful STK Query verification:', {
          paymentId: payment.id,
          checkoutRequestId,
          verificationResult,
        });
      } else {
        console.info('Production payment callback confirmed:', {
          paymentId: payment.id,
          checkoutRequestId,
        });
      }
      return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    if (stkCallback?.ResultCode !== undefined && stkCallback.ResultCode !== 0) {
      const callbackStatus = stkCallback.ResultCode === 1032
        ? 'CANCELLED'
        : stkCallback.ResultCode === 1037
          ? 'TIMEOUT'
          : 'FAILED';
      const { error: updateError } = await supabase
        .from('payments')
        .update({
          status: callbackStatus,
          result_code: stkCallback.ResultCode,
          result_desc: stkCallback.ResultDesc ?? 'M-Pesa payment was not completed.',
        })
        .eq('id', payment.id)
        .neq('status', 'SUCCESS');
      if (updateError) throw new Error(`Could not record payment callback: ${updateError.message}`);
      return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    await checkPayment(supabase, savedPayment);
    return jsonResponse({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown callback processing error.';
    console.error('mpesa-callback failed:', message);
    return jsonResponse({
      ResultCode: 1,
      ResultDesc: 'Callback processing failed.',
      error: message,
    }, 500);
  }
});
