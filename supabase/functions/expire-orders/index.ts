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
    const { data, error } = await supabase.rpc('expire_pending_orders', {
      p_grace_seconds: 30,
    });
    if (error) throw new Error(`Could not expire orders: ${error.message}`);
    return jsonResponse({ expired: data });
  } catch (error) {
    console.error('expire-orders failed:', error);
    return jsonResponse({ error: 'Could not expire pending orders.' }, 500);
  }
});
