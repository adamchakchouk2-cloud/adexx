import { NextResponse } from 'next/server';
import { requireUser, UUID } from '@/lib/auth';
import { RING_SECONDS } from '@/lib/config';


export const runtime = 'nodejs';
const err = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const ctx = await requireUser();
  if (!ctx) return err('Unauthorized', 401);
  const { user, admin } = ctx;
  const body = await req.json().catch(() => ({}));
  const calleeId = String(body.calleeId ?? '').toLowerCase();
  if (!UUID.test(calleeId) || calleeId === user.id) return err('Invalid friend.', 400);

  const [a, b] = [user.id, calleeId].sort();
  const [{ data: link }, { data: callee }] = await Promise.all([
    admin.from('friendships').select('user_a').eq('user_a', a).eq('user_b', b).maybeSingle(),
    admin.from('profiles').select('revoked_at').eq('id', calleeId).maybeSingle(),
  ]);
  if (!link || !callee || callee.revoked_at) return err('You can only call approved friends.', 403);

  const now = new Date();
  const nowIso = now.toISOString();
  await admin.from('calls').update({ status: 'missed', ended_at: nowIso }).eq('status', 'ringing').lt('expires_at', nowIso);
  // stale active calls (both sides crashed) never block anyone for more than 3 hours
  await admin.from('calls').update({ status: 'ended', ended_at: nowIso }).eq('status', 'active')
    .lt('answered_at', new Date(now.getTime() - 3 * 3600_000).toISOString());

  const ids = `${user.id},${calleeId}`;
  const { data: busy } = await admin.from('calls').select('id,caller_id')
    .in('status', ['ringing', 'active']).or(`caller_id.in.(${ids}),callee_id.in.(${ids})`).limit(1);
  if (busy?.length) return err('Your friend is busy or you are already in a call.', 409);

  const { data: call, error } = await admin.from('calls').insert({
    caller_id: user.id, callee_id: calleeId,
    expires_at: new Date(now.getTime() + (RING_SECONDS + 10) * 1000).toISOString(),
  }).select().single();
  if (error) return err('Could not start the call.', 500);
  return NextResponse.json({ call });
}
