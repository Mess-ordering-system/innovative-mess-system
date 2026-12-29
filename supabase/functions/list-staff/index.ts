import { getOptionalUserId, createServiceClient } from '../_shared/supabase.ts';
import { handleOptions, jsonResponse } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  const optionsResponse = handleOptions(request);
  if (optionsResponse) return optionsResponse;
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    let callerId: string | null;
    try {
      callerId = await getOptionalUserId(request);
    } catch (error) {
      if (error instanceof Error && (
        error.message === 'Invalid authorization header.' ||
        error.message === 'Invalid user session.'
      )) {
        return jsonResponse({ error: 'Authentication required.' }, 401);
      }
      throw error;
    }
    if (!callerId) return jsonResponse({ error: 'Authentication required.' }, 401);

    const supabase = createServiceClient();
    const { data: caller, error: callerError } = await supabase
      .from('staff_users')
      .select('role, is_active')
      .eq('id', callerId)
      .maybeSingle();
    if (callerError) throw new Error(`Could not verify admin access: ${callerError.message}`);
    if (!caller?.is_active || caller.role !== 'ADMIN') {
      return jsonResponse({ error: 'Only active admins can view the staff directory.' }, 403);
    }

    const [{ data: staffRows, error: staffError }, { data: authUsers, error: usersError }] =
      await Promise.all([
        supabase
          .from('staff_users')
          .select('id, full_name, role, is_active')
          .order('full_name'),
        supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);
    if (staffError) throw new Error(`Could not load staff roles: ${staffError.message}`);
    if (usersError) throw new Error(`Could not load staff account emails: ${usersError.message}`);

    const userById = new Map((authUsers?.users ?? []).map((user) => [user.id, user]));
    const staff = (staffRows ?? []).map((member) => {
      const user = userById.get(member.id);
      const metadataName = user?.user_metadata?.full_name;
      return {
        id: member.id,
        email: user?.email ?? '',
        fullName: member.full_name || (typeof metadataName === 'string' ? metadataName : ''),
        role: member.role,
        isActive: member.is_active,
      };
    });

    return jsonResponse({ staff });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown staff directory error.';
    console.error('list-staff failed:', message);
    return jsonResponse({ error: message }, 500);
  }
});
