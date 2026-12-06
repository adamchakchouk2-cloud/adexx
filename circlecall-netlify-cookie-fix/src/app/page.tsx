import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import Dashboard from '@/components/Dashboard';
import SignOutButton from '@/components/SignOutButton';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const ctx = await requireUser();
  if (!ctx) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-6 text-center">
        <div className="space-y-4">
          <p className="text-lg font-medium">Your access is not active.</p>
          <p className="text-sm text-zinc-400">Ask the owner of this circle to restore your access.</p>
          <SignOutButton label />
        </div>
      </main>
    );
  }
  const { user, profile } = ctx;
  const sb = await createClient();
  const { data: links } = await sb.from('friendships').select('user_a,user_b');
  const ids = (links ?? []).map((l: any) => (l.user_a === user.id ? l.user_b : l.user_a));
  const { data: friends } = ids.length
    ? await sb.from('profiles').select('id,display_name,avatar_url').in('id', ids).is('revoked_at', null).order('display_name')
    : { data: [] };
  return (
    <Dashboard
      me={{ id: user.id, display_name: profile.display_name, avatar_url: profile.avatar_url }}
      friends={friends ?? []}
      isOwner={profile.role === 'owner'}
    />
  );
}
