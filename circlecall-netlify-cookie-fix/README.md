# CircleCall — private friends-only voice calls

Next.js 15.5+ · Supabase (Auth, Postgres, Realtime, RLS) · LiveKit (WebRTC). Rename the app with `NEXT_PUBLIC_APP_NAME`.

## 1. Supabase
1. Create a project at supabase.com.
2. SQL Editor → run `supabase/migrations/0001_init.sql`.
3. **Authentication → Providers → Email**: turn **off** "Allow new users to sign up" (no public registration).
4. **Realtime → Settings**: turn **off** "Allow public access" (forces private presence channels).
5. **Authentication → Users → Add user** (your email + password, auto-confirm). Then in SQL Editor:
   ```sql
   insert into public.profiles (id, display_name, role)
   select id, 'Your Name', 'owner' from auth.users where email = 'you@example.com';
   ```
6. **Project Settings → API**: copy Project URL, `anon` key, `service_role` key.

## 2. LiveKit
Create a project at cloud.livekit.io (free tier, includes TURN). Copy the WebSocket URL (`wss://…`), API key and API secret.

## 3. Run locally
```bash
cp .env.example .env.local   # fill every value
npm install
npm run dev                  # http://localhost:3000
```
Microphone access needs HTTPS (localhost is exempt).

## 4. Deploy on Netlify
1. Push the **contents of this folder** (the files `package.json`, `netlify.toml`, `src/`, etc.) to the repository root. If you keep the project inside a subfolder named `circlecall`, set Netlify's **Base directory** to `circlecall`.
2. Netlify → Add new site → Import from Git. Do not deploy this as a static drag-and-drop site: it needs Next.js server functions for authentication, invites, and call tokens.
3. Build settings must be: **Build command** `npm run build`; **Publish directory** `.next`; **Base directory** blank when the repository root contains `package.json`. `netlify.toml` already sets the build command, publish directory, and Node 24. The repository includes `next-env.d.ts` so Next.js type declarations are present from the start. Netlify automatically installs its current Next.js runtime; do not add a manually pinned legacy plugin.
4. Add these environment variables in Site configuration → Environment variables, and make sure they are available to both builds and functions:
   - `NEXT_PUBLIC_APP_NAME` = `CircleCall`
   - `NEXT_PUBLIC_SITE_URL` = your real deployed URL, e.g. `https://your-site.netlify.app` (not `http://localhost:3000`)
   - `NEXT_PUBLIC_SUPABASE_URL` = Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Supabase anon/public key
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase service-role key (server-only; never prefix with `NEXT_PUBLIC_`)
   - `NEXT_PUBLIC_LIVEKIT_URL` = your LiveKit WebSocket URL (`wss://...`)
   - `LIVEKIT_API_KEY` = LiveKit API key
   - `LIVEKIT_API_SECRET` = LiveKit API secret (server-only; never prefix with `NEXT_PUBLIC_`)
5. Trigger a **new deploy after adding or changing environment variables**. The `NEXT_PUBLIC_*` values are included in the client bundle at build time.
6. In Supabase Authentication → URL Configuration, add your Netlify URL as the Site URL / allowed redirect URL. Run the SQL migration before testing the app.

Never put `SUPABASE_SERVICE_ROLE_KEY` or `LIVEKIT_API_SECRET` in a `NEXT_PUBLIC_*` variable.

## 5. Use
Sign in as owner → shield icon → **Invite a friend** → send the one-time link. Revoke access or change who can call whom in the same page.

## 6. If Netlify still fails
Open Deploys → the failed deploy → Deploy log. The first actual error (not the final generic failure line) identifies whether it is a dependency/build problem or a missing configuration value. The message `Build script returned non-zero exit code: 2` alone is only a summary and does not identify the cause. Common setup mistakes are a wrong Base directory, leaving the Publish directory as `public`, forgetting one of the environment variables, or changing variables without redeploying.

## 7. Two-device test checklist
- [ ] Owner on laptop, friend on phone (mobile data, not the same Wi-Fi); both signed in
- [ ] Each sees the other **Online**; closing one tab turns it **Offline**
- [ ] Call → incoming screen with name/avatar and ring animation
- [ ] Decline → caller sees "Call declined"; both histories updated
- [ ] No answer for 30 s → caller "No answer", callee "Missed call"
- [ ] Accept → both say Connecting, then a timer starts only when both are in the room; audio works both ways
- [ ] Mute → friend hears nothing; unmute restores
- [ ] Block mic permission → clear error, call is not started/accepted
- [ ] Turn Wi-Fi off for ~5 s → "Reconnecting…", then recovers (or call ends cleanly)
- [ ] End from either side → both return to dashboard
- [ ] During a call, a third friend sees you as **On a call** and cannot call you
- [ ] Revoke a friend → they are signed out of access, cannot call or be called
- [ ] Reused or expired invite link → "not valid"
- [ ] Logged-out `POST /api/calls` → 401
