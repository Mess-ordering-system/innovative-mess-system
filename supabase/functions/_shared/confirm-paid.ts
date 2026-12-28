import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export async function confirmPaid(
  supabase: SupabaseClient,
  input: {
    paymentId: string;
    receipt: string;
    resultCode: number;
    resultDescription: string;
  },
): Promise<void> {
  const { error } = await supabase.rpc('confirm_paid', {
    p_payment_id: input.paymentId,
    p_mpesa_receipt: input.receipt,
    p_result_code: input.resultCode,
    p_result_desc: input.resultDescription,
  });
  if (error) throw new Error(`Could not confirm payment: ${error.message}`);
}
