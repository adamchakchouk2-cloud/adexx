import { createHash } from 'crypto';
import { createClient, createAdmin } from '@/lib/supabase/server';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Verified session user + active (non-revoked) profile, or null. */
export async function requireUser() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const admin = createAdmin();
  const { data: profile } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (!profile || profile.revoked_at) return null;
  return { user, profile, admin };
}
