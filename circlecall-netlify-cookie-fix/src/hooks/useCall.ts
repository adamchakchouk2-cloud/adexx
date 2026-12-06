'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { createClient } from '@/lib/supabase/client';
import { RING_SECONDS } from '@/lib/config';

export type CallRow = {
  id: string; caller_id: string; callee_id: string; status: string;
  created_at: string; answered_at: string | null; ended_at: string | null; expires_at: string;
};
export type Phase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active';
const DONE = ['ended', 'declined', 'missed', 'canceled', 'failed'];

async function api<T = any>(path: string, body: object = {}): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? 'Request failed');
  return j;
}

async function ensureMic() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Calls need HTTPS and a browser with microphone support.');
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
  } catch {
    throw new Error('Microphone is blocked. Allow microphone access in your browser settings, then try again.');
  }
}

export function useCall(meId: string, onDone?: () => void) {
  const sb = useMemo(() => createClient(), []);
  const [call, setCall] = useState<CallRow | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [muted, setMuted] = useState(false);
  const [conn, setConn] = useState<'ok' | 'reconnecting'>('ok');
  const [notice, setNotice] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const callRef = useRef<CallRow | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const roomRef = useRef<Room | null>(null);
  const timers = useRef<number[]>([]);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const set = (c: CallRow | null, p: Phase) => { callRef.current = c; phaseRef.current = p; setCall(c); setPhase(p); };
  const clearTimers = () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; };
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const teardown = (msg?: string) => {
    clearTimers();
    const r = roomRef.current;
    roomRef.current = null;
    r?.disconnect();
    set(null, 'idle');
    setMuted(false); setConn('ok'); setStartedAt(null); setSeconds(0);
    if (msg) setNotice(msg);
    doneRef.current?.();
  };

  const hangup = async (msg?: string, body: object = {}) => {
    const c = callRef.current;
    if (!c) return;
    const p = phaseRef.current;
    const action = p === 'incoming' ? 'decline' : p === 'outgoing' ? 'cancel' : 'end';
    teardown(msg);
    try { await api(`/api/calls/${c.id}/${action}`, body); } catch {}
  };

  const join = async (c: CallRow) => {
    set(c, 'connecting');
    clearTimers();
    try {
      const { token, url } = await api<{ token: string; url: string }>(`/api/calls/${c.id}/token`);
      if (callRef.current?.id !== c.id) return;
      const room = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      roomRef.current = room;
      const live = () => {
        if (phaseRef.current === 'connecting') { set(callRef.current, 'active'); setStartedAt(Date.now()); clearTimers(); }
      };
      room.on(RoomEvent.TrackSubscribed, (t) => {
        if (t.kind === Track.Kind.Audio) { const el = t.attach(); el.style.display = 'none'; document.body.appendChild(el); }
      });
      room.on(RoomEvent.TrackUnsubscribed, (t) => t.detach().forEach((e) => e.remove()));
      room.on(RoomEvent.ParticipantConnected, live);
      room.on(RoomEvent.ParticipantDisconnected, () => { hangup('Your friend left the call.'); });
      room.on(RoomEvent.Reconnecting, () => setConn('reconnecting'));
      room.on(RoomEvent.Reconnected, () => setConn('ok'));
      room.on(RoomEvent.Disconnected, () => { if (roomRef.current === room) hangup('Connection lost.'); });
      await room.connect(url, token);
      await room.localParticipant.setMicrophoneEnabled(true);
      await room.startAudio().catch(() => {});
      if (room.remoteParticipants.size > 0) live();
      later(() => { if (phaseRef.current === 'connecting') hangup('Your friend could not connect.'); }, 20000);
    } catch (e: any) {
      await hangup(e?.message ?? 'Could not connect.');
    }
  };

  const start = async (friendId: string) => {
    if (phaseRef.current !== 'idle') return;
    setNotice(null);
    try {
      await ensureMic();
      const { call: c } = await api<{ call: CallRow }>('/api/calls', { calleeId: friendId });
      set(c, 'outgoing');
      later(() => { if (phaseRef.current === 'outgoing') hangup('No answer.', { timeout: true }); }, RING_SECONDS * 1000);
    } catch (e: any) { setNotice(e.message); }
  };

  const accept = async () => {
    const c = callRef.current;
    if (!c || phaseRef.current !== 'incoming') return;
    try {
      await ensureMic();
      const { call: a } = await api<{ call: CallRow }>(`/api/calls/${c.id}/accept`);
      await join(a);
    } catch (e: any) { await hangup(e.message); }
  };

  const onRow = (row: CallRow) => {
    if (row.caller_id !== meId && row.callee_id !== meId) return;
    const cur = callRef.current;
    if (!cur) {
      const left = new Date(row.expires_at).getTime() - Date.now();
      if (row.status === 'ringing' && row.callee_id === meId && left > 0) {
        set(row, 'incoming');
        later(() => { if (callRef.current?.id === row.id && phaseRef.current === 'incoming') teardown('Missed call.'); }, left);
      }
      return;
    }
    if (row.id !== cur.id) return;
    if (DONE.includes(row.status)) {
      const incoming = phaseRef.current === 'incoming';
      const msg = row.status === 'declined' ? 'Call declined.'
        : row.status === 'missed' || (row.status === 'canceled' && incoming) ? (incoming ? 'Missed call.' : 'No answer.')
        : row.status === 'ended' ? 'Call ended.' : 'Call failed.';
      teardown(msg);
      return;
    }
    if (row.status === 'active' && row.caller_id === meId && phaseRef.current === 'outgoing') join(row);
  };
  const onRowRef = useRef(onRow);
  onRowRef.current = onRow;

  useEffect(() => {
    const ch = sb.channel(`calls:${meId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, (p) => onRowRef.current(p.new as CallRow))
      .subscribe(async (s) => {
        if (s !== 'SUBSCRIBED') return;
        const { data } = await sb.from('calls').select('*').eq('callee_id', meId).eq('status', 'ringing')
          .gt('expires_at', new Date().toISOString()).limit(1);
        if (data?.[0]) onRowRef.current(data[0] as CallRow);
      });
    return () => { sb.removeChannel(ch); };
  }, [sb, meId]);

  useEffect(() => {
    if (!startedAt) return;
    const i = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(i);
  }, [startedAt]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const leave = () => {
      const c = callRef.current;
      if (!c) return;
      const a = phaseRef.current === 'incoming' ? 'decline' : phaseRef.current === 'outgoing' ? 'cancel' : 'end';
      navigator.sendBeacon(`/api/calls/${c.id}/${a}`, new Blob(['{}'], { type: 'application/json' }));
    };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); roomRef.current?.disconnect(); };
  }, []);

  const toggleMute = async () => {
    const r = roomRef.current;
    if (!r) return;
    const next = !muted;
    await r.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  };

  return {
    call, phase, muted, conn, notice, seconds,
    start, accept, decline: () => hangup(), hangup: () => hangup(), toggleMute,
  };
}
