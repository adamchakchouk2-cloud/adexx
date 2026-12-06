import { NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';
import { requireUser, UUID } from '@/lib/auth';


export const runtime = 'nodejs';
const err = (error: string, status: number) => NextResponse.json({ error }, { status });
const ok = (call: unknown) => NextResponse.json({ call });

export async function POST(req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  const ctx = await requireUser();
  if (!ctx) return err('Unauthorized', 401);
  const { user, profile, admin } = ctx;
  if (!UUID.test(id)) return err('Not found', 404);

  const { data: call } = await admin.from('calls').select('*').eq('id', id).maybeSingle();
  // Not a participant => indistinguishable from "does not exist"
  if (!call || (call.caller_id !== user.id && call.callee_id !== user.id)) return err('Not found', 404);

  const isCaller = call.caller_id === user.id;
  const body = await req.json().catch(() => ({}));
  const nowIso = new Date().toISOString();

  const close = async (status: string) => {
    const { data } = await admin.from('calls').update({ status, ended_at: nowIso })
      .eq('id', id).in('status', ['ringing', 'active']).select().maybeSingle();
    await admin.from('call_participants').update({ left_at: nowIso }).eq('call_id', id).is('left_at', null);
    return data ?? call;
  };

  if (call.status === 'ringing' && new Date(call.expires_at).getTime() < Date.now() && (action === 'accept' || action === 'token')) {
    await close('missed');
    return err('This call expired.', 410);
  }

  switch (action) {
    case 'accept': {
      if (isCaller || call.status !== 'ringing') return err('Cannot accept this call.', 409);
      const { data } = await admin.from('calls').update({ status: 'active', answered_at: nowIso })
        .eq('id', id).eq('status', 'ringing').select().maybeSingle();
      return data ? ok(data) : err('Call is no longer available.', 409);
    }
    case 'decline':
      if (isCaller) return err('Forbidden', 403);
      return ok(call.status === 'ringing' ? await close('declined') : call);
    case 'cancel':
      if (!isCaller) return err('Forbidden', 403);
      return ok(call.status === 'ringing' ? await close(body.timeout ? 'missed' : 'canceled') : call);
    case 'end': {
      if (call.status === 'ringing') return ok(await close(isCaller ? 'canceled' : 'declined'));
      return ok(call.status === 'active' ? await close('ended') : call);
    }
    case 'token': {
      if (call.status !== 'active') return err('Call is not active.', 409);
      const key = process.env.LIVEKIT_API_KEY, secret = process.env.LIVEKIT_API_SECRET, url = process.env.NEXT_PUBLIC_LIVEKIT_URL;
      if (!key || !secret || !url) return err('Voice server is not configured.', 500);
      await admin.from('call_participants').upsert({ call_id: id, user_id: user.id, joined_at: nowIso, left_at: null });
      const at = new AccessToken(key, secret, { identity: user.id, name: profile.display_name, ttl: '1h' });
      at.addGrant({ room: id, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
      return NextResponse.json({ token: await at.toJwt(), url });
    }
    default:
      return err('Not found', 404);
  }
}
