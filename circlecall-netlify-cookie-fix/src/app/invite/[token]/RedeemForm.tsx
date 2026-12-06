'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function RedeemForm({ token, email, appName }: { token: string; email: string; appName: string }) {
  const router = useRouter();
  const [displayName, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await fetch('/api/invites/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, displayName, password }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? 'Something went wrong.'); setBusy(false); return; }
    const { error: se } = await createClient().auth.signInWithPassword({ email: j.email, password });
    if (se) { router.replace('/login'); return; }
    router.replace('/'); router.refresh();
  }

  return (
    <form onSubmit={submit} className="w-full space-y-4 rounded-3xl border border-white/10 bg-white/5 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Join {appName}</h1>
      <p className="text-sm text-zinc-400">Creating the account for <span className="text-zinc-200">{email}</span></p>
      <input required maxLength={40} value={displayName} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name"
        className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-violet-400" />
      <input type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (10+ characters)" aria-label="Password"
        className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-violet-400" />
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 py-2.5 font-medium disabled:opacity-50">{busy ? 'Creating…' : 'Create account'}</button>
    </form>
  );
}
