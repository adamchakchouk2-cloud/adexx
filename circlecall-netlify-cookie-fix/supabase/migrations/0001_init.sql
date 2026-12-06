-- CircleCall schema. Run once in Supabase SQL editor.
create extension if not exists pgcrypto;

create type public.call_status as enum ('ringing','active','ended','declined','missed','canceled','failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  role text not null default 'member' check (role in ('owner','member')),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  email text not null,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  connect_all boolean not null default true,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  status public.call_status not null default 'ringing',
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  expires_at timestamptz not null,
  check (caller_id <> callee_id)
);
create index calls_caller_idx on public.calls (caller_id, created_at desc);
create index calls_callee_idx on public.calls (callee_id, created_at desc);

create table public.call_participants (
  call_id uuid not null references public.calls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (call_id, user_id)
);

-- helpers (security definer so policies don't recurse)
create function public.is_active() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and revoked_at is null) $$;

create function public.are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.friendships where user_a = least(a, b) and user_b = greatest(a, b)) $$;

-- RLS: everything on. Writes to invitations/friendships/calls/call_participants happen only
-- through the server (service role), which bypasses RLS.
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
alter table public.friendships enable row level security;
alter table public.calls enable row level security;
alter table public.call_participants enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (public.is_active() and (id = auth.uid() or public.are_friends(auth.uid(), id)));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_active()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

create policy friendships_select on public.friendships for select to authenticated
  using (public.is_active() and auth.uid() in (user_a, user_b));

create policy calls_select on public.calls for select to authenticated
  using (public.is_active() and auth.uid() in (caller_id, callee_id));

create policy call_participants_select on public.call_participants for select to authenticated
  using (public.is_active() and exists (
    select 1 from public.calls c where c.id = call_id and auth.uid() in (c.caller_id, c.callee_id)));

-- Block direct writes from clients entirely
revoke insert, delete on all tables in schema public from anon, authenticated;
revoke all on public.invitations from anon, authenticated;
revoke update, insert, delete on public.calls, public.call_participants, public.friendships from anon, authenticated;

-- Realtime: call events (RLS applies) + private presence channel
alter publication supabase_realtime add table public.calls;

create policy "presence read" on realtime.messages for select to authenticated
  using (realtime.topic() = 'circle-presence' and extension = 'presence' and public.is_active());
create policy "presence write" on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'circle-presence' and extension = 'presence' and public.is_active());

-- After creating YOUR user in Supabase Auth, make yourself the owner:
-- insert into public.profiles (id, display_name, role)
--   select id, 'Owner', 'owner' from auth.users where email = 'you@example.com';
