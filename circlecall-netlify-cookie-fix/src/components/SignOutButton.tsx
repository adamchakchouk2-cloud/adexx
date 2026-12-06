'use client';
import { LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function SignOutButton({ label = false }: { label?: boolean }) {
  return (
    <button
      onClick={async () => { await createClient().auth.signOut(); window.location.href = '/login'; }}
      className="flex items-center gap-2 rounded-xl p-2 text-sm text-zinc-400 transition hover:bg-white/10 hover:text-white"
      aria-label="Sign out" title="Sign out"
    >
      <LogOut size={18} />{label && 'Sign out'}
    </button>
  );
}
