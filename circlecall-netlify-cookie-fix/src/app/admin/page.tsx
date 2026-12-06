import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import AdminPanel from '@/components/AdminPanel';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== 'owner') redirect('/');
  const { admin } = ctx;
  const [m, i, l] = await Promise.all([
    admin.from('profiles').select('id,display_name,role,revoked_at').order('created_at'),
    admin.from('invitations').select('id,email,expires_at,used_at,revoked_at').order('created_at', { ascending: false }).limit(30),
    admin.from('friendships').select('user_a,user_b'),
  ]);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <Link href="/" className="text-sm text-zinc-400 hover:text-white">← Back</Link>
      <AdminPanel me={ctx.user.id} members={m.data ?? []} invites={i.data ?? []} links={l.data ?? []} />
    </main>
  );
}
