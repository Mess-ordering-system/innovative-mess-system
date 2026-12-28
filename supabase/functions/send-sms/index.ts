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
    const { data: queuedMessages, error: queueError } = await supabase
      .from('sms_log')
      .select('id, phone, kind, message, attempts')
      .eq('status', 'QUEUED')
      .order('created_at')
      .limit(100);
    if (queueError) throw new Error(`Could not load queued SMS messages: ${queueError.message}`);

    const results: Array<{ id: string; status: 'SENT' | 'SKIPPED' }> = [];
    for (const queued of queuedMessages ?? []) {
      const { data: sentMessage, error: updateError } = await supabase
        .from('sms_log')
        .update({
          status: 'SENT',
          sent_at: new Date().toISOString(),
          attempts: queued.attempts + 1,
        })
        .eq('id', queued.id)
        .eq('status', 'QUEUED')
        .select('id, phone, kind, message')
        .maybeSingle();
      if (updateError) {
        throw new Error(`Could not mark SMS ${queued.id} as sent: ${updateError.message}`);
      }

      if (!sentMessage) {
        results.push({ id: queued.id, status: 'SKIPPED' });
        continue;
      }

      console.info('[send-sms demo] Marking queued message as sent without an external provider.', {
        id: sentMessage.id,
        phone: sentMessage.phone,
        kind: sentMessage.kind,
        message: sentMessage.message,
      });
      results.push({ id: sentMessage.id, status: 'SENT' });
    }

    return jsonResponse({
      processed: results.length,
      sent: results.filter((result) => result.status === 'SENT').length,
      results,
    });
  } catch (error) {
    console.error('send-sms failed:', error);
    return jsonResponse({ error: 'Could not process queued SMS messages.' }, 500);
  }
});
