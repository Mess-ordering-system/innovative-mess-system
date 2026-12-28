import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { confirmPaid } from './confirm-paid.ts';
import { queryStkPush } from './daraja.ts';

interface PaymentRow {
  id: string;
  checkout_request_id: string;
  raw_callback: unknown;
}

function callbackReceipt(rawCallback: unknown): string | null {
  if (!rawCallback || typeof rawCallback !== 'object') return null;
  const callback = rawCallback as {
    Body?: { stkCallback?: { CallbackMetadata?: { Item?: Array<{ Name?: string; Value?: unknown }> } } };
  };
  const items = callback.Body?.stkCallback?.CallbackMetadata?.Item ?? [];
  const receiptItem = items.find((item) => item.Name === 'MpesaReceiptNumber');
  return typeof receiptItem?.Value === 'string' ? receiptItem.Value : null;
}

export async function checkPayment(
  supabase: SupabaseClient,
  payment: PaymentRow,
): Promise<'pending' | 'success' | 'cancelled' | 'timeout' | 'failed'> {
  const result = await queryStkPush(payment.checkout_request_id);
  const terminalStatus = result.resultCode === 1032
    ? 'CANCELLED'
    : result.resultCode === 1037
      ? 'TIMEOUT'
      : result.resultCode !== null && result.resultCode !== 0
        ? 'FAILED'
        : null;

  const { error: recordError } = await supabase.rpc('record_payment_query', {
    p_payment_id: payment.id,
    p_result_code: result.resultCode,
    p_result_desc: result.resultDescription,
    p_terminal_status: terminalStatus,
  });
  if (recordError) throw new Error(`Could not record payment status query: ${recordError.message}`);

  if (result.resultCode === 0) {
    const receipt = result.receipt ?? callbackReceipt(payment.raw_callback);
    if (!receipt) return 'pending';
    await confirmPaid(supabase, {
      paymentId: payment.id,
      receipt,
      resultCode: result.resultCode,
      resultDescription: result.resultDescription,
    });
    return 'success';
  }

  if (terminalStatus === 'CANCELLED') return 'cancelled';
  if (terminalStatus === 'TIMEOUT') return 'timeout';
  if (terminalStatus === 'FAILED') return 'failed';
  return 'pending';
}
