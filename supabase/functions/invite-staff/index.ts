import { getOptionalUserId, createServiceClient } from '../_shared/supabase.ts';
import { handleOptions, jsonResponse } from '../_shared/http.ts';

interface InviteStaffRequest {
  email?: string;
  fullName?: string;
  role?: string;
}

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
      return jsonResponse({ error: 'Only active admins can invite staff.' }, 403);
    }

    let body: InviteStaffRequest;
    try {
      body = await request.json() as InviteStaffRequest;
    } catch {
      return jsonResponse({ error: 'A JSON request body is required.' }, 400);
    }

    if (typeof body.email !== 'string') {
      return jsonResponse({ error: 'Enter a valid email address.' }, 400);
    }
    if (body.fullName !== undefined && typeof body.fullName !== 'string') {
      return jsonResponse({ error: 'Full name must be text.' }, 400);
    }
    const email = body.email.trim().toLowerCase();
    const fullName = body.fullName?.trim() || email.split('@')[0] || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Enter a valid email address.' }, 400);
    }
    if (body.fullName && body.fullName.trim().length > 100) {
      return jsonResponse({ error: 'Full name must be 100 characters or fewer.' }, 400);
    }
    if (body.role !== 'kitchen' && body.role !== 'admin') {
      return jsonResponse({ error: 'Choose Kitchen / Staff or Admin.' }, 400);
    }

    const staffRole = body.role === 'admin' ? 'ADMIN' : 'STAFF';
    const { data: invitation, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
      data: { role: staffRole, full_name: fullName },
    });
    if (inviteError) {
      console.error('Could not send staff invitation:', inviteError.message);
      return jsonResponse({ error: inviteError.message }, 409);
    }
    if (!invitation.user) {
      console.error('Staff invitation returned no user record.');
      return jsonResponse({ error: 'The invitation was sent, but no user record was returned.' }, 502);
    }

    const { error: roleError } = await supabase
      .from('staff_users')
      .upsert({
        id: invitation.user.id,
        full_name: fullName,
        role: staffRole,
        is_active: true,
      }, { onConflict: 'id' });
    if (roleError) {
      console.error('Invitation sent but staff role assignment failed:', roleError.message);
      return jsonResponse({
        error: 'The invite was sent, but staff access could not be assigned. Check the Edge Function logs.',
      }, 500);
    }

    return jsonResponse({
      ok: true,
      userId: invitation.user.id,
      email: invitation.user.email ?? email,
      role: body.role,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown invitation error.';
    console.error('invite-staff failed:', message);
    return jsonResponse({ error: message }, 500);
  }
});
