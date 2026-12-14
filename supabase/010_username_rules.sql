-- Stashd: username change rules.
--   • Your name can change any time. Your @username can change once every 30 days.
--   • Setting your first username doesn't count as a change.
--   • Your old @username stays reserved for you for 14 days (only you can take it back).
-- Run once in Supabase: SQL Editor → + New query → paste all → Run. Safe to run again.

alter table public.profiles add column if not exists username_changed_at timestamptz;

-- Old usernames on hold. No policies: only the functions below (security definer) use it.
create table if not exists public.username_holds (
  username text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  held_until timestamptz not null
);
alter table public.username_holds enable row level security;
revoke all on public.username_holds from anon, authenticated;

-- Is a username free for me? (Also callable before signing up.)
create or replace function public.username_available(u text)
returns boolean language sql stable security definer set search_path = '' as $$
  select u ~ '^[a-z0-9_.]{3,20}$'
     and not public.is_reserved_username(u)
     and not exists (select 1 from public.profiles p where p.username = u and p.id is distinct from auth.uid())
     and not exists (select 1 from public.username_holds h
                     where h.username = u and h.held_until > now() and h.user_id is distinct from auth.uid());
$$;
revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

create or replace function public.enforce_username_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.username_changed_at := null;
  else
    -- Only this trigger sets the change date.
    new.username_changed_at := old.username_changed_at;
    if new.username is not distinct from old.username then return new; end if;
  end if;

  if new.username is not null and exists (
    select 1 from public.username_holds h
    where h.username = new.username and h.held_until > now() and h.user_id <> new.id
  ) then
    raise exception 'username_held: that username is reserved' using errcode = '23505';
  end if;

  if tg_op = 'UPDATE' and old.username is not null then
    if old.username_changed_at is not null and old.username_changed_at > now() - interval '30 days' then
      raise exception 'username_change_too_soon: you can change your username again on %',
        to_char(old.username_changed_at + interval '30 days', 'DD Mon YYYY') using errcode = 'P0001';
    end if;
    insert into public.username_holds (username, user_id, held_until)
    values (old.username, new.id, now() + interval '14 days')
    on conflict (username) do update set user_id = excluded.user_id, held_until = excluded.held_until;
    new.username_changed_at := now();
  end if;

  -- Taking back your own held name frees the hold.
  delete from public.username_holds where username = new.username and user_id = new.id;
  delete from public.username_holds where held_until < now();
  return new;
end;
$$;

drop trigger if exists profiles_username_rules on public.profiles;
create trigger profiles_username_rules before insert or update on public.profiles
  for each row execute function public.enforce_username_rules();
