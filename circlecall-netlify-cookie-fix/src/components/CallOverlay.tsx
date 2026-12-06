'use client';
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import Avatar, { type Person } from './Avatar';
import type { Phase } from '@/hooks/useCall';

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

type Props = {
  phase: Phase; peer?: Person; conn: 'ok' | 'reconnecting'; muted: boolean; seconds: number;
  onAccept: () => void; onDecline: () => void; onHangup: () => void; onMute: () => void;
};

export default function CallOverlay({ phase, peer, conn, muted, seconds, onAccept, onDecline, onHangup, onMute }: Props) {
  if (phase === 'idle') return null;
  const name = peer?.display_name ?? 'Unknown';
  const ringing = phase === 'incoming' || phase === 'outgoing';
  const status = phase === 'incoming' ? 'Incoming call'
    : phase === 'outgoing' ? 'Calling…'
    : phase === 'connecting' ? 'Connecting…'
    : conn === 'reconnecting' ? 'Reconnecting…' : fmt(seconds);

  return (
    <div role="dialog" aria-live="polite" aria-label={status}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#07070d]/95 px-6 pb-[max(3rem,env(safe-area-inset-bottom))] pt-[max(4rem,env(safe-area-inset-top))] backdrop-blur-xl">
      <p className={`text-base tabular-nums ${conn === 'reconnecting' ? 'text-amber-300' : 'text-violet-300'}`}>{status}</p>

      <div className="flex flex-col items-center gap-8">
        <div className="relative grid h-40 w-40 place-items-center">
          {ringing && <><span className="ring-wave" /><span className="ring-wave" /><span className="ring-wave" /></>}
          <div className="relative"><Avatar name={name} url={peer?.avatar_url} size={160} /></div>
        </div>
        <h2 className="text-3xl font-semibold tracking-tight">{name}</h2>
      </div>

      <div className="flex items-center gap-8">
        {phase === 'incoming' ? (
          <>
            <button onClick={onDecline} aria-label="Decline" className="grid h-20 w-20 place-items-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/30 transition active:scale-95"><PhoneOff size={32} /></button>
            <button onClick={onAccept} aria-label="Accept" className="grid h-20 w-20 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 transition active:scale-95"><Phone size={32} /></button>
          </>
        ) : (
          <>
            {phase === 'active' && (
              <button onClick={onMute} aria-pressed={muted} aria-label={muted ? 'Unmute' : 'Mute'}
                className={`grid h-20 w-20 place-items-center rounded-full transition active:scale-95 ${muted ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>
                {muted ? <MicOff size={32} /> : <Mic size={32} />}
              </button>
            )}
            <button onClick={onHangup} aria-label="End call" className="grid h-20 w-20 place-items-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/30 transition active:scale-95"><PhoneOff size={32} /></button>
          </>
        )}
      </div>
    </div>
  );
}
