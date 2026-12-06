import { createAdmin } from '@/lib/supabase/server';
import { hashToken } from '@/lib/auth';
import { APP_NAME } from '@/lib/config';
import RedeemForm from './RedeemForm';

export const dynamic = 'force-dynamic';

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: inv } = await createAdmin().from('invitations').select('email')
    .eq('token_hash', hashToken(token)).is('used_at', null).is('revoked_at', null)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-6">
      {inv ? (
        <RedeemForm token={token} email={inv.email} appName={APP_NAME} />
      ) : (
        <div className="space-y-2 text-center">
          <p className="text-lg font-medium">This invite is not valid.</p>
          <p className="text-sm text-zinc-400">It may have expired, been used, or been revoked. Ask the owner for a new link.</p>
        </div>
      )}
    </main>
  );
}
