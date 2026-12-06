'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Phone } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { APP_NAME } from '@/lib/config';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setError('Wrong email or password.'); setBusy(false); return; }
    router.replace('/'); router.refresh();
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-6">
      <form onSubmit={submit} className="w-full space-y-4 rounded-3xl border border-white/10 bg-white/5 p-6">
        <div className="mb-2 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600"><Phone size={22} /></div>
          <h1 className="text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
        </div>
        <p className="text-sm text-zinc-400">Private circle. Sign in with the account from your invite.</p>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email"
          className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-violet-400" />
        <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password"
          className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-violet-400" />
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 py-2.5 font-medium disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
