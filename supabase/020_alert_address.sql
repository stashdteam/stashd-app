-- 020: where report emails are sent (run after 019). Safe to run more than once.
-- This is the web app address of the "Stashd alerts" Google Apps Script (testing/stashd-alerts.gs),
-- running in stashd.team@gmail.com. The address alone can't send email: the script also checks the
-- secret alert_key, which stays only in Supabase (app_secrets) and in the script, never in this repo.
-- If you redeploy the script as a NEW deployment (new address), put the new address here and run it again.
insert into public.app_secrets (name, value)
values ('alert_url', 'https://script.google.com/macros/s/AKfycbzm9heaPqV6W5etTbeFK7MukY3RsDmiMqDVa7dD5JD-spE49N0TGdeDHqVl9GI-yl28DA/exec')
on conflict (name) do update set value = excluded.value;

-- Check: two rows, alert_key and alert_url.
select name, left(value, 45) as starts_with from public.app_secrets where name in ('alert_key', 'alert_url');
