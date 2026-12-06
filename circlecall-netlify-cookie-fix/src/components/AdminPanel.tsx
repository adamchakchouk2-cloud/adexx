'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Member = { id: string; display_name: string; role: string; revoked_at: string | null };
type Invite = { id: string; email: string; expires_at: string; used_at: string | null; revoked_at: string | null };
type Link = { user_a: string; user_b: string };

const card = 'rounded-3xl border border-white/10 bg-white/5 p-4';
const field = 'rounded-xl border border-white/10 bg-black/30 px-3 py-2 outline-none focus:border-violet-400';
const btn = 'rounded-xl bg-white/10 px-3 py-1.5 text-sm transition hover:bg-white/20';

export default function AdminPanel({ me, members, invites, links }: { me: string; members: Member[]; invites: Invite[]; links: Link[] }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [connectAll, setConnectAll] = useState(true);
  const [link, setLink] = useState('');
  const [err, setErr] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const name = (id: string) => members.find((m) => m.id === id)?.display_name ?? '?';
  const active = members.filter((m) => !m.revoked_at);
  const pending = invites.filter((i) => !i.used_at && !i.revoked_at && +new Date(i.expires_at) > Date.now());

  async function act(body: object) {
    setErr('');
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error ?? 'Failed.'); return null; }
    router.refresh();
    return j;
  }

  return (
    <div className="space-y-6">
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}

      <section className={card}>
        <h2 className="mb-3 font-medium">Invite a friend</h2>
        <div className="flex flex-wrap gap-2">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@email.com" aria-label="Friend email" className={`${field} min-w-0 flex-1`} />
          <button onClick={async () => { const j = await act({ action: 'createInvite', email, connectAll }); if (j) { setLink(j.link); setEmail(''); } }}
            className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 font-medium">Create link</button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={connectAll} onChange={(e) => setConnectAll(e.target.checked)} /> Connect with everyone already in the circle
        </label>
        {link && (
          <div className="mt-3 space-y-2 rounded-xl bg-black/30 p-3 text-sm">
            <p className="text-zinc-400">Send this link only to that friend. It works once and expires in 7 days.</p>
            <p className="break-all text-violet-200">{link}</p>
            <button className={btn} onClick={() => navigator.clipboard.writeText(link)}>Copy</button>
          </div>
        )}
        {pending.length > 0 && (
          <ul className="mt-4 divide-y divide-white/5 text-sm">
            {pending.map((i) => (
              <li key={i.id} className="flex items-center justify-between py-2"><span>{i.email}</span>
                <button className={btn} onClick={() => act({ action: 'revokeInvite', id: i.id })}>Revoke</button></li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 font-medium">Members</h2>
        <ul className="divide-y divide-white/5 text-sm">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between py-2">
              <span className={m.revoked_at ? 'text-zinc-500 line-through' : ''}>{m.display_name}{m.role === 'owner' && ' (owner)'}</span>
              {m.id !== me && (m.revoked_at
                ? <button className={btn} onClick={() => act({ action: 'restoreUser', id: m.id })}>Restore</button>
                : <button className={`${btn} text-red-300`} onClick={() => confirm(`Revoke access for ${m.display_name}?`) && act({ action: 'revokeUser', id: m.id })}>Revoke access</button>)}
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className="mb-3 font-medium">Who can call whom</h2>
        <ul className="divide-y divide-white/5 text-sm">
          {links.length === 0 && <li className="py-2 text-zinc-400">No links yet.</li>}
          {links.map((l) => (
            <li key={l.user_a + l.user_b} className="flex items-center justify-between py-2"><span>{name(l.user_a)} ↔ {name(l.user_b)}</span>
              <button className={btn} onClick={() => act({ action: 'unlink', a: l.user_a, b: l.user_b })}>Remove</button></li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {[[a, setA, 'First person'], [b, setB, 'Second person']].map(([v, set, label]: any) => (
            <select key={label} value={v} onChange={(e) => set(e.target.value)} aria-label={label} className={`${field} flex-1`}>
              <option value="">{label}</option>
              {active.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
            </select>
          ))}
          <button className={btn} onClick={() => act({ action: 'link', a, b })}>Connect</button>
        </div>
      </section>
    </div>
  );
}
