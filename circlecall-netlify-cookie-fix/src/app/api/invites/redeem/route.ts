import { NextResponse } from 'next/server';
import { createAdmin } from '@/lib/supabase/server';
import { hashToken } from '@/lib/auth';


export const runtime = 'nodejs';
const err = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const d = await req.json().catch(() => ({}));
  const token = String(d.token ?? ''), name = String(d.displayName ?? '').trim(), password = String(d.password ?? '');
  if (!token || name.length < 1 || name.length > 40) return err('Enter a name (up to 40 characters).', 400);
  if (password.length < 10) return err('Password must be at least 10 characters.', 400);

  const admin = createAdmin();
  const nowIso = new Date().toISOString();
  // Atomically claim the invite so it can only be used once
  const { data: inv } = await admin.from('invitations').update({ used_at: nowIso })
    .eq('token_hash', hashToken(token)).is('used_at', null).is('revoked_at', null).gt('expires_at', nowIso)
    .select().maybeSingle();
  if (!inv) return err('This invite is invalid, expired or already used.', 410);

  const unclaim = () => admin.from('invitations').update({ used_at: null }).eq('id', inv.id);
  const { data: created, error } = await admin.auth.admin.createUser({ email: inv.email, password, email_confirm: true });
  if (error || !created.user) { await unclaim(); return err(error?.message ?? 'Could not create the account.', 400); }

  const uid = created.user.id;
  const { error: pe } = await admin.from('profiles').insert({ id: uid, display_name: name });
  if (pe) { await admin.auth.admin.deleteUser(uid); await unclaim(); return err('Could not create the profile.', 500); }

  let friendIds: string[] = [inv.invited_by];
  if (inv.connect_all) {
    const { data: all } = await admin.from('profiles').select('id').is('revoked_at', null).neq('id', uid);
    friendIds = (all ?? []).map((p: any) => p.id);
  }
  if (friendIds.length) {
    await admin.from('friendships').upsert(friendIds.map((f) => {
      const [a, b] = [uid, f].sort();
      return { user_a: a, user_b: b };
    }));
  }
  return NextResponse.json({ ok: true, email: inv.email });
}
