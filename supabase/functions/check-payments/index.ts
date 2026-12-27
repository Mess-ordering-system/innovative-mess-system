import { checkPayment } from '../_shared/payment-status.ts';
import { handleOptions, hasServiceRoleToken, jsonResponse } from '../_shared/http.ts';
import { createServiceClient } from '../_shared/supabase.ts';

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    if (!hasServiceRoleToken(request)) {
      return jsonResponse({ error: 'Unauthorized.' }, 401);
    }
    const supabase = createServiceClient();
    const recentCutoff = new Date(Date.now() - 6 * 60_000).toISOString();
    const { data: payments, error } = await supabase
      .from('payments')
      .select('id, checkout_request_id, raw_callback')
      .eq('status', 'INITIATED')
      .not('checkout_request_id', 'is', null)
      .gte('created_at', recentCutoff)
      .order('created_at')
      .limit(100);
    if (error) throw new Error(`Could not load open payments: ${error.message}`);

    const results: Array<{ paymentId: string; status: string }> = [];
    for (const payment of payments ?? []) {
      try {
        const status = await checkPayment(supabase, payment);
        results.push({ paymentId: payment.id, status });
      } catch (error) {
        console.error(`Payment status query failed for ${payment.id}:`, error);
        results.push({ paymentId: payment.id, status: 'query-error' });
      }
    }

    return jsonResponse({ checked: results.length, results });
  } catch (error) {
    console.error('check-payments failed:', error);
    return jsonResponse({ error: 'Could not check open payments.' }, 500);
  }
});
