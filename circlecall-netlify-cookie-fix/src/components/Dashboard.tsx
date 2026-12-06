'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Search, Settings, Shield } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { APP_NAME } from '@/lib/config';
import { useCall, type CallRow } from '@/hooks/useCall';
import { usePresence } from '@/hooks/usePresence';
import Avatar, { type Person } from './Avatar';
import CallOverlay from './CallOverlay';
import SignOutButton from './SignOutButton';

const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const dur = (c: CallRow) => {
  if (!c.answered_at || !c.ended_at) return '';
  const s = Math.max(0, Math.round((+new Date(c.ended_at) - +new Date(c.answered_at)) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const eff = (c: CallRow) => (c.status === 'ringing' && +new Date(c.expires_at) < Date.now() ? 'missed' : c.status);

export default function Dashboard({ me, friends, isOwner }: { me: Person; friends: Person[]; isOwner: boolean }) {
  const sb = useMemo(() => createClient(), []);
  const router = useRouter();
  const [history, setHistory] = useState<CallRow[]>([]);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.display_name);
  const [avatar, setAvatar] = useState(me.avatar_url ?? '');
  const [msg, setMsg] = useState('');

  const loadHistory = async () => {
    const { data } = await sb.from('calls').select('*').order('created_at', { ascending: false }).limit(20);
    setHistory((data ?? []) as CallRow[]);
  };
  const c = useCall(me.id, () => { setTimeout(loadHistory, 900); });
  const online = usePresence(me.id, c.phase !== 'idle');
  useEffect(() => { loadHistory(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(friends.map((f) => [f.id, f])), [friends]);
  const peerId = c.call ? (c.call.caller_id === me.id ? c.call.callee_id : c.call.caller_id) : null;
  const shown = friends.filter((f) => f.display_name.toLowerCase().includes(q.trim().toLowerCase()));

  const saveProfile = async () => {
    setMsg('');
    const url = avatar.trim();
    if (url && !/^https:\/\//.test(url)) return setMsg('Picture link must start with https://');
    const { error } = await sb.from('profiles').update({ display_name: name.trim(), avatar_url: url || null }).eq('id', me.id);
    if (error) return setMsg('Could not save. Check the name (1–40 characters).');
    setEditing(false);
    router.refresh();
  };

  const statusOf = (f: Person) => {
    if (c.phase === 'outgoing' && peerId === f.id) return { text: 'Ringing…', dot: 'bg-violet-400' };
    const p = online[f.id];
    if (!p) return { text: 'Offline', dot: 'bg-zinc-600' };
    return p.busy ? { text: 'On a call', dot: 'bg-amber-400' } : { text: 'Online', dot: 'bg-emerald-400' };
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 px-4 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600"><Phone size={20} /></div>
          <span className="text-xl font-semibold tracking-tight">{APP_NAME}</span>
        </div>
        <div className="flex items-center gap-1">
          {isOwner && <Link href="/admin" className="rounded-xl p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white" aria-label="Admin" title="Admin"><Shield size={18} /></Link>}
          <button onClick={() => setEditing((v) => !v)} className="rounded-xl p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white" aria-label="Profile" title="Profile"><Settings size={18} /></button>
          <SignOutButton />
        </div>
      </header>

      {c.notice && <p role="status" className="rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">{c.notice}</p>}

      <section className="flex items-center gap-4 rounded-3xl border border-white/10 bg-white/5 p-4">
        <Avatar name={me.display_name} url={me.avatar_url} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-medium">{me.display_name}</p>
          <p className="flex items-center gap-2 text-sm text-zinc-400"><span className="h-2 w-2 rounded-full bg-emerald-400" />Online</p>
        </div>
      </section>

      {editing && (
        <section className="grid gap-3 rounded-3xl border border-white/10 bg-white/5 p-4 sm:grid-cols-[1fr_1fr_auto]">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Your name" aria-label="Your name"
            className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 outline-none focus:border-violet-400" />
          <input value={avatar} onChange={(e) => setAvatar(e.target.value)} placeholder="Picture link (https://…)" aria-label="Picture link"
            className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 outline-none focus:border-violet-400" />
          <button onClick={saveProfile} className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 font-medium">Save</button>
          {msg && <p className="text-sm text-red-300 sm:col-span-3">{msg}</p>}
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
        <section className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
            <Search size={16} className="text-zinc-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search friends" aria-label="Search friends"
              className="w-full bg-transparent py-2.5 outline-none placeholder:text-zinc-500" />
          </div>
          {friends.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-zinc-400">No friends yet. Ask the owner to invite you to the circle.</p>
          ) : shown.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-zinc-400">No friend matches “{q}”.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {shown.map((f) => {
                const s = statusOf(f);
                const can = !!online[f.id] && !online[f.id].busy && c.phase === 'idle';
                return (
                  <li key={f.id} className="flex items-center gap-3 py-3">
                    <div className="relative">
                      <Avatar name={f.display_name} url={f.avatar_url} />
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#12121c] ${s.dot}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{f.display_name}</p>
                      <p className="text-sm text-zinc-400">{s.text}</p>
                    </div>
                    <button onClick={() => c.start(f.id)} disabled={!can} aria-label={`Call ${f.display_name}`}
                      title={can ? 'Call' : 'Available when your friend is online'}
                      className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 transition enabled:hover:brightness-110 enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-30">
                      <Phone size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <h2 className="mb-2 font-medium">Recent calls</h2>
          {history.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-zinc-400">Your calls will show up here.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {history.map((h) => {
                const out = h.caller_id === me.id;
                const st = eff(h);
                const missed = !out && (st === 'missed' || st === 'canceled');
                const other = byId.get(out ? h.callee_id : h.caller_id);
                const Icon = missed ? PhoneMissed : out ? PhoneOutgoing : PhoneIncoming;
                const label = st === 'ended' ? dur(h) || 'Ended' : st === 'missed' ? (out ? 'No answer' : 'Missed') : st === 'canceled' ? (out ? 'Canceled' : 'Missed') : st === 'declined' ? 'Declined' : st === 'failed' ? 'Failed' : 'In progress';
                return (
                  <li key={h.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <Icon size={16} className={missed ? 'text-red-400' : 'text-zinc-400'} />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate ${missed ? 'text-red-300' : ''}`}>{other?.display_name ?? 'Former friend'}</p>
                      <p className="text-xs text-zinc-500">{when(h.created_at)}</p>
                    </div>
                    <span className="tabular-nums text-zinc-400">{label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <CallOverlay phase={c.phase} peer={peerId ? byId.get(peerId) : undefined} conn={c.conn} muted={c.muted} seconds={c.seconds}
        onAccept={c.accept} onDecline={c.decline} onHangup={c.hangup} onMute={c.toggleMute} />
    </main>
  );
}
