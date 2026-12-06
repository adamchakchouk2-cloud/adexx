import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { requireUser, hashToken, UUID } from '@/lib/auth';


export const runtime = 'nodejs';
const err = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== 'owner') return err('Forbidden', 403);
  const { user, admin } = ctx;
  const d = await req.json().catch(() => ({}));
  const id = String(d.id ?? '').toLowerCase();
  const nowIso = new Date().toISOString();

  switch (d.action) {
    case 'createInvite': {
      const email = String(d.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err('Enter a valid email.', 400);
      const token = randomBytes(32).toString('base64url');
      const { error } = await admin.from('invitations').insert({
        token_hash: hashToken(token), email, invited_by: user.id, connect_all: d.connectAll !== false,
        expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
      });
      if (error) return err('Could not create the invite.', 500);
      const configuredSite = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      const site = configuredSite && !/^https?:\/\/localhost(?::\d+)?$/i.test(configuredSite)
        ? configuredSite
        : new URL(req.url).origin;
      return NextResponse.json({ link: `${site.replace(/\/$/, '')}/invite/${token}` });
    }
    case 'revokeInvite':
      if (!UUID.test(id)) return err('Invalid id.', 400);
      await admin.from('invitations').update({ revoked_at: nowIso }).eq('id', id).is('used_at', null);
      return NextResponse.json({ ok: true });
    case 'revokeUser':
    case 'restoreUser': {
      if (!UUID.test(id) || id === user.id) return err('Invalid user.', 400);
      const revoke = d.action === 'revokeUser';
      await admin.from('profiles').update({ revoked_at: revoke ? nowIso : null }).eq('id', id);
      await admin.auth.admin.updateUserById(id, { ban_duration: revoke ? '876000h' : 'none' });
      if (revoke) {
        await admin.from('calls').update({ status: 'ended', ended_at: nowIso })
          .in('status', ['ringing', 'active']).or(`caller_id.eq.${id},callee_id.eq.${id}`);
      }
      return NextResponse.json({ ok: true });
    }
    case 'link':
    case 'unlink': {
      const [a, b] = [String(d.a ?? '').toLowerCase(), String(d.b ?? '').toLowerCase()].sort();
      if (!UUID.test(a) || !UUID.test(b) || a === b) return err('Pick two different people.', 400);
      if (d.action === 'link') await admin.from('friendships').upsert({ user_a: a, user_b: b });
      else await admin.from('friendships').delete().eq('user_a', a).eq('user_b', b);
      return NextResponse.json({ ok: true });
    }
    default:
      return err('Unknown action.', 400);
  }
}
