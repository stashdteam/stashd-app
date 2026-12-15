-- Stashd: phone push notifications (price drops, back in stock).
-- Run once in Supabase: SQL Editor → + New query → paste → Run. Safe to run again.
-- Each phone that allows notifications saves its Expo push token here. Only the server
-- (the clever-worker function, with the service role) reads them to send pushes.
create table if not exists public.push_tokens (
  token text primary key check (char_length(token) between 10 and 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;   -- no direct access; use the two functions below

-- Save this phone's token for me. A phone moves to whoever signed in on it last.
create or replace function public.register_push_token(t text, p text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (t, (select auth.uid()), case when p in ('ios', 'android') then p end, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Stop pushes to this phone (sign out, or notifications switched off).
create or replace function public.unregister_push_token(t text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = t and user_id = (select auth.uid());
$$;

revoke execute on function public.register_push_token(text, text) from public;
revoke execute on function public.unregister_push_token(text) from public;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
