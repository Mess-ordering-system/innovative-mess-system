import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export interface ConfirmPaidResult {
  order_id: string;
  status: string;
  idempotent: boolean;
  needs_swap?: boolean;
}

export async function confirmPaid(
  supabase: SupabaseClient,
  input: {
    paymentId: string;
    receipt: string;
    resultCode: number;
    resultDescription: string;
  },
): Promise<ConfirmPaidResult> {
  const { data, error } = await supabase.rpc('confirm_paid', {
    p_payment_id: input.paymentId,
    p_mpesa_receipt: input.receipt,
    p_result_code: input.resultCode,
    p_result_desc: input.resultDescription,
  });
  if (error) {
    console.error('confirm_paid RPC failed:', {
      paymentId: input.paymentId,
      message: error.message,
    });
    throw new Error(`Could not confirm payment: ${error.message}`);
  }

  if (!data || typeof data !== 'object') {
    throw new Error('confirm_paid RPC returned an invalid result.');
  }
  const result = data as Record<string, unknown>;
  if (
    typeof result.order_id !== 'string' ||
    typeof result.status !== 'string' ||
    typeof result.idempotent !== 'boolean'
  ) {
    throw new Error('confirm_paid RPC returned an incomplete result.');
  }

  return {
    order_id: result.order_id,
    status: result.status,
    idempotent: result.idempotent,
    ...(typeof result.needs_swap === 'boolean' ? { needs_swap: result.needs_swap } : {}),
  };
}
