-- 022: security limits (29 Dec 2026). Run once in the Supabase SQL editor, after 016 and 018.
-- 1. Report limits: at most 10 "Something wrong?" product reports and 5 safety reports per person per hour,
--    so one account can't flood the team's inbox or push notifications.
-- 2. Photo uploads: the photos bucket only takes images (JPEG, PNG, WebP, HEIC, GIF), up to 5 MB each.
-- (Photos are deleted with the account by the app and website, through Storage, before delete_my_account().)

-- ---------- 1. Report limits ----------
create or replace function public.issue_reports_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and (select count(*) from public.issue_reports
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'report_limit' using hint = 'At most 10 product reports an hour.';
  end if;
  return new;
end $$;
drop trigger if exists issue_reports_limit on public.issue_reports;
create trigger issue_reports_limit before insert on public.issue_reports
  for each row execute function public.issue_reports_limit();

create or replace function public.reports_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports
      where reporter_id = new.reporter_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'report_limit' using hint = 'At most 5 safety reports an hour.';
  end if;
  return new;
end $$;
drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports
  for each row execute function public.reports_limit();

create index if not exists issue_reports_user_time on public.issue_reports (user_id, created_at desc);
create index if not exists reports_reporter_time on public.reports (reporter_id, created_at desc);

-- ---------- 2. Photo upload limits ----------
update storage.buckets
   set file_size_limit = 5242880,   -- 5 MB
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
 where id = 'photos';

-- Check: should show the photos bucket with 5242880 and the image types.
select id, file_size_limit, allowed_mime_types from storage.buckets where id = 'photos';
