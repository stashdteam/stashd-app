-- 021: app error log (28 Dec 2026). Run once in the Supabase SQL editor.
-- When the phone app hits an error (a screen that fails to draw, or a code error), it saves a short
-- record here: what went wrong, on which screen, which build and phone. No item data, notes or links.
-- Only the Stashd team can read it (Table Editor > app_errors, or Claude via review_errors()).

create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  message text not null check (length(message) <= 500),
  stack text check (length(stack) <= 4000),
  screen text check (length(screen) <= 200),
  fatal boolean not null default false,
  app_version text check (length(app_version) <= 40),
  os text check (length(os) <= 60),
  device text check (length(device) <= 80)
);
create index if not exists app_errors_at on public.app_errors (at desc);

alter table public.app_errors enable row level security;
drop policy if exists "app_errors: add own" on public.app_errors;
create policy "app_errors: add own" on public.app_errors for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "app_errors: team reads" on public.app_errors;
create policy "app_errors: team reads" on public.app_errors for select to authenticated
  using ((select public.is_team()));
revoke all on public.app_errors from anon;
grant insert (message, stack, screen, fatal, app_version, os, device) on public.app_errors to authenticated;
grant select on public.app_errors to authenticated;

-- At most 30 records per person per hour (a loop on one phone can't flood the table).
create or replace function public.app_errors_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.app_errors where user_id = new.user_id and at > now() - interval '1 hour') >= 30 then
    return null;   -- quietly skip
  end if;
  return new;
end $$;
drop trigger if exists app_errors_limit on public.app_errors;
create trigger app_errors_limit before insert on public.app_errors for each row execute function public.app_errors_limit();

-- Claude's read access (same key as review_reports): newest 200 errors, no user ids.
create or replace function public.review_errors() returns setof jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.review_key_ok() then raise exception 'not allowed'; end if;
  return query select jsonb_build_object('id', e.id, 'at', e.at, 'message', e.message, 'stack', e.stack, 'screen', e.screen,
    'fatal', e.fatal, 'app_version', e.app_version, 'os', e.os, 'device', e.device)
    from public.app_errors e order by e.at desc limit 200;
end $$;
revoke execute on function public.review_errors() from public;
grant execute on function public.review_errors() to anon, authenticated;

-- Check: should list the table with 0 rows.
select count(*) as app_errors from public.app_errors;
