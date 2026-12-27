-- 019: Admin console + email alerts for every report. Run after 016, 017 and 018. Safe to run more than once.
--
-- • Every new "Something wrong?" report (018) and every safety report (016: profile/board/item) emails
--   stashd.team@gmail.com through a small Google Apps Script web app (testing/stashd-alerts.gs) that runs
--   in the Stashd Gmail account. No email password or API key is stored anywhere: the database only knows
--   the script's web address + a random key, both kept in app_secrets (service role only).
-- • The team (is_team(), from 018) can see and handle ALL reports on the website admin page (?admin=1).
-- • Triage: each report gets a priority. Safety reports are always high (App Store / Google Play expect
--   action within 24 hours). Product reports are normal, and go high when 3+ open reports name the same
--   product (same link, see link_key() in 017). Repeat reports point at the first one (duplicate_of).
-- • Closing the loop: when the team marks a product report Fixed, the person who sent it gets a push:
--   "Thanks! We fixed how Stashd reads H&M."

-- ---------- settings: where to send emails ----------
-- After deploying testing/stashd-alerts.gs as a web app, run (with your own web app address):
--   insert into public.app_secrets (name, value) values ('alert_url', 'https://script.google.com/macros/s/…/exec')
--     on conflict (name) do update set value = excluded.value;
-- and copy the key into the script's ALERT_KEY with:  select value from public.app_secrets where name = 'alert_key';
insert into public.app_secrets (name, value)
values ('alert_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

create or replace function public.email_team(p_subject text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare u text; k text;
begin
  select value into u from public.app_secrets where name = 'alert_url';
  select value into k from public.app_secrets where name = 'alert_key';
  if u is null or u not like 'https://script.google.com/%' then return; end if;   -- not set up yet
  perform net.http_post(url := u, headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('key', k, 'subject', left(p_subject, 200), 'body', left(p_body, 20000)));
exception when others then
  return;   -- an email problem never blocks a report
end;
$$;
revoke all on function public.email_team(text, text) from public, anon, authenticated;

create or replace function public.admin_link(p_tab text, p_id text)
returns text language sql immutable set search_path = '' as $$
  select 'https://stashdteam.github.io/stashd-app/?admin=' || p_tab || '&r=' || p_id;
$$;

-- ---------- product reports (018): triage fields ----------
alter table public.issue_reports add column if not exists priority text not null default 'normal';
alter table public.issue_reports drop constraint if exists issue_reports_priority_check;
alter table public.issue_reports add constraint issue_reports_priority_check check (priority in ('low', 'normal', 'high'));
alter table public.issue_reports add column if not exists resolved_at timestamptz;
alter table public.issue_reports add column if not exists duplicate_of bigint references public.issue_reports(id) on delete set null;
alter table public.issue_reports add column if not exists link_key text generated always as (public.link_key(url)) stored;
create index if not exists issue_reports_link on public.issue_reports (link_key);
grant update (priority, duplicate_of) on public.issue_reports to authenticated;

create or replace function public.issue_triage()
returns trigger language plpgsql security definer set search_path = '' as $$
declare first_id bigint; n int;
begin
  select min(id), count(*) into first_id, n from public.issue_reports
   where link_key = public.link_key(new.url) and status in ('new', 'looking', 'need_info');
  new.duplicate_of := first_id;
  if n + 1 >= 3 then
    new.priority := 'high';
    update public.issue_reports set priority = 'high' where link_key = public.link_key(new.url) and status in ('new', 'looking', 'need_info');
  end if;
  return new;
end;
$$;
drop trigger if exists issue_reports_triage on public.issue_reports;
create trigger issue_reports_triage before insert on public.issue_reports for each row execute function public.issue_triage();

-- resolved_at follows the status; Fixed pushes a thank-you to the reporter.
create or replace function public.issue_resolve()
returns trigger language plpgsql security definer set search_path = '' as $$
declare msgs jsonb;
begin
  if new.status in ('fixed', 'wont_fix') and old.status not in ('fixed', 'wont_fix') then new.resolved_at := now();
  elsif new.status not in ('fixed', 'wont_fix') then new.resolved_at := null; end if;
  if new.status = 'fixed' and old.status <> 'fixed' and new.user_id is not null then
    select jsonb_agg(jsonb_build_object('to', t.token, 'sound', 'default', 'title', 'Thanks for your report',
             'body', 'We fixed how Stashd reads ' || coalesce(new.store, 'that store') || '. Refresh the price to see it.',
             'data', jsonb_build_object('path', '/issues')))
      into msgs from public.push_tokens t where t.user_id = new.user_id;
    if msgs is not null then
      perform net.http_post(url := 'https://exp.host/--/api/v2/push/send',
        headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb, body := msgs);
    end if;
  end if;
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists issue_reports_resolve on public.issue_reports;
create trigger issue_reports_resolve before update on public.issue_reports for each row execute function public.issue_resolve();

-- Email for each new product report.
create or replace function public.email_issue()
returns trigger language plpgsql security definer set search_path = '' as $$
declare who text; probs text; rd jsonb := coalesce(new.read, '{}'::jsonb);
begin
  select '@' || username into who from public.profiles where id = new.user_id;
  select string_agg(case p when 'price' then 'Wrong price' when 'old_price' then 'Wrong old price / sale' when 'photos' then 'Wrong or missing photos'
                           when 'name' then 'Wrong name' when 'stock' then 'Wrong sold out / in stock' else 'Something else' end, ', ')
    into probs from unnest(new.problems) p;
  perform public.email_team(
    '[Stashd] ' || case when new.priority = 'high' then 'HIGH · ' else '' end || 'Report #' || new.id || ' · ' || coalesce(new.store, 'store') || ' · ' || coalesce(probs, 'Something else'),
    'New "Something wrong?" report #' || new.id || E'\n\n' ||
    'Problem: ' || coalesce(probs, '') || E'\n' ||
    'Product: ' || coalesce(rd->>'title', '') || E'\n' ||
    'Link: ' || new.url || E'\n' ||
    'Stashd read: ' || coalesce((rd->>'currency') || ' ' || (rd->>'price'), 'no price') ||
      coalesce(' (was ' || (rd->>'was_price') || ')', '') || ' · ' || coalesce(jsonb_array_length(rd->'images'), 0) || ' photos' || E'\n' ||
    'Store shows: ' || coalesce(new.expected, '—') || E'\n' ||
    'Note: ' || coalesce(new.note, '—') || E'\n' ||
    'From: ' || coalesce(who, 'a user') || ' · ' || coalesce(new.device, '') || case when new.page is null then ' · no page report' else ' · page report attached' end || E'\n' ||
    case when new.duplicate_of is not null then 'Same product as report #' || new.duplicate_of || E'\n' else '' end ||
    'Priority: ' || new.priority || E'\n\n' ||
    'Open it: ' || public.admin_link('issues', new.id::text));
  return new;
end;
$$;
drop trigger if exists issue_reports_email on public.issue_reports;
create trigger issue_reports_email after insert on public.issue_reports for each row execute function public.email_issue();

-- ---------- safety reports (016): the team can review and act ----------
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check (status in ('open', 'reviewing', 'removed', 'dismissed'));
alter table public.reports add column if not exists team_notes text;
alter table public.reports add column if not exists action_taken text;   -- what was done: "board removed", "user warned"…
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists updated_at timestamptz not null default now();

drop policy if exists "reports: team reads" on public.reports;
create policy "reports: team reads" on public.reports for select to authenticated using ((select public.is_team()));
drop policy if exists "reports: team updates" on public.reports;
create policy "reports: team updates" on public.reports for update to authenticated
  using ((select public.is_team())) with check ((select public.is_team()));
grant update (status, team_notes, action_taken) on public.reports to authenticated;

create or replace function public.report_resolve()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status in ('removed', 'dismissed') and old.status not in ('removed', 'dismissed') then new.resolved_at := now();
  elsif new.status not in ('removed', 'dismissed') then new.resolved_at := null; end if;
  return new;
end;
$$;
drop trigger if exists reports_resolve on public.reports;
create trigger reports_resolve before update on public.reports for each row execute function public.report_resolve();

create or replace function public.email_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare who text; target text;
begin
  select '@' || username into who from public.profiles where id = new.reporter_id;
  select '@' || username into target from public.profiles where id = new.target_user;
  perform public.email_team(
    '[Stashd] SAFETY · ' || initcap(new.kind) || ' reported: ' || coalesce(new.target_name, '') || ' (' || new.reason || ')',
    'New safety report. Please review within 24 hours.' || E'\n\n' ||
    'What: ' || new.kind || ' "' || coalesce(new.target_name, '') || '"' || E'\n' ||
    'Owner: ' || coalesce(target, '—') || E'\n' ||
    'Reason: ' || new.reason || E'\n' ||
    'Note: ' || coalesce(new.note, '—') || E'\n' ||
    'Reported by: ' || coalesce(who, 'a user') || E'\n\n' ||
    'Review it: ' || public.admin_link('safety', new.id::text));
  return new;
end;
$$;
drop trigger if exists reports_email on public.reports;
create trigger reports_email after insert on public.reports for each row execute function public.email_report();

-- Admin page numbers: open reports, high priority, safety reports older than 24 hours.
create or replace function public.admin_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'issues_open', (select count(*) from public.issue_reports where status in ('new', 'looking', 'need_info')),
    'issues_new', (select count(*) from public.issue_reports where status = 'new'),
    'issues_high', (select count(*) from public.issue_reports where status in ('new', 'looking', 'need_info') and priority = 'high'),
    'safety_open', (select count(*) from public.reports where status in ('open', 'reviewing')),
    'safety_overdue', (select count(*) from public.reports where status in ('open', 'reviewing') and created_at < now() - interval '24 hours'));
end;
$$;
grant execute on function public.admin_counts() to authenticated;

select 'alert email set up' as step, exists (select 1 from public.app_secrets where name = 'alert_url') as done;
