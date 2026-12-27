-- 018: "Something wrong?" reports for wrong prices, photos, names or stock, plus the team tracker.
-- Anyone signed in can report an item or a link (app + website). Each report keeps what Stashd read
-- and, from the phone app, a page report (what the page shows: prices, crossed-out prices, photos).
-- The Stashd team (the @stashd account + people in team_members) sees every report in the tracker
-- (website ?issues=1) and gets a push for each new one. Claude reads new reports and writes
-- suggestions with review_reports() / review_note(), which need the 'review' key from app_secrets
-- sent as the x-review-key header (saved as a network secret in the Claude environment, never in chat).
-- Safe to run more than once.

-- Team: the @stashd account is always on it. Add yourself with:
--   insert into public.team_members (user_id) select id from public.profiles where username = 'YOUR_USERNAME' on conflict do nothing;
create table if not exists public.team_members (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.team_members enable row level security;
revoke all on public.team_members from anon, authenticated;

create or replace function public.is_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where user_id = (select auth.uid()))
      or exists (select 1 from public.profiles where id = (select auth.uid()) and username = 'stashd');
$$;
grant execute on function public.is_team() to authenticated;

create table if not exists public.issue_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  item_id uuid references public.items(id) on delete set null,
  url text not null,
  store text,
  problems text[] not null default '{}',         -- price, old_price, photos, name, stock, other
  expected text,                                 -- "the right price is AED 80"
  note text,
  read jsonb,                                    -- what Stashd read: price, currency, was, photos, title…
  page jsonb,                                    -- page report from the phone (prices with struck flags, photos, page data)
  device text,                                   -- ios / android / web + app version
  status text not null default 'new' check (status in ('new', 'looking', 'need_info', 'fixed', 'wont_fix')),
  claude_notes text,                             -- Claude's findings + suggested fix
  team_notes text,                               -- your notes
  fixed_in text                                  -- build / commit where it was fixed
);
create index if not exists issue_reports_status on public.issue_reports (status, created_at desc);
alter table public.issue_reports enable row level security;

drop policy if exists "issues: add own" on public.issue_reports;
create policy "issues: add own" on public.issue_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and length(url) < 2000 and coalesce(length(note), 0) < 2000 and coalesce(length(expected), 0) < 200);
drop policy if exists "issues: read own or team" on public.issue_reports;
create policy "issues: read own or team" on public.issue_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_team()));
drop policy if exists "issues: team updates" on public.issue_reports;
create policy "issues: team updates" on public.issue_reports for update to authenticated
  using ((select public.is_team())) with check ((select public.is_team()));
grant select, insert on public.issue_reports to authenticated;
grant update (status, team_notes, fixed_in, claude_notes, updated_at) on public.issue_reports to authenticated;

create or replace function public.issue_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists issue_reports_touch on public.issue_reports;
create trigger issue_reports_touch before update on public.issue_reports for each row execute function public.issue_touch();

-- Push to the team's phones: "Price report: H&M · Regular Fit Oxford shirt".
create or replace function public.push_issue()
returns trigger language plpgsql security definer set search_path = '' as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', t.token, 'sound', 'default',
           'title', initcap(coalesce(new.problems[1], 'other')) || ' report: ' || coalesce(new.store, 'a store'),
           'body', left(coalesce(new.read->>'title', new.url), 120),
           'data', jsonb_build_object('path', '/issues')))
    into msgs
    from public.push_tokens t
    where t.user_id in (select user_id from public.team_members union select id from public.profiles where username = 'stashd');
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb, body := msgs);
  end if;
  return new;
exception when others then
  return new;   -- a failed push never loses the report
end;
$$;
drop trigger if exists issue_reports_push on public.issue_reports;
create trigger issue_reports_push after insert on public.issue_reports for each row execute function public.push_issue();

-- Claude's access: a long random key, kept only in app_secrets (service role) and in the Claude
-- environment's network secrets. Copy it with:  select value from public.app_secrets where name = 'review';
insert into public.app_secrets (name, value)
values ('review', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

create or replace function public.review_key_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  k := coalesce(current_setting('request.headers', true)::json->>'x-review-key', '');
  return length(k) >= 32 and k = (select value from public.app_secrets where name = 'review');
end;
$$;
revoke all on function public.review_key_ok() from public, anon, authenticated;

-- Reports Claude should look at (default: new + looking + need_info), oldest first.
create or replace function public.review_reports(p_status text[] default array['new', 'looking', 'need_info'], p_limit int default 30)
returns setof public.issue_reports language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.review_key_ok() then raise exception 'not allowed'; end if;
  return query select * from public.issue_reports where status = any (p_status) order by created_at limit least(p_limit, 100);
end;
$$;
-- Claude writes findings + suggestion; status only to looking / need_info (fixed is the team's call).
create or replace function public.review_note(p_id bigint, p_notes text, p_status text default 'looking')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.review_key_ok() then raise exception 'not allowed'; end if;
  if p_status not in ('looking', 'need_info') then raise exception 'status must be looking or need_info'; end if;
  update public.issue_reports set claude_notes = left(p_notes, 20000), status = case when status in ('fixed', 'wont_fix') then status else p_status end
   where id = p_id;
end;
$$;
grant execute on function public.review_reports(text[], int), public.review_note(bigint, text, text) to anon, authenticated;

select 'issue_reports' as made, count(*) from public.issue_reports
union all select 'team_members', count(*) from public.team_members;
