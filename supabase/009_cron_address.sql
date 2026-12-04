-- Stashd: point the hourly price check at the link reader's real address.
-- The function shows as "read-link" in the dashboard but its address is "clever-worker".
-- Run once in Supabase: SQL Editor → + New query → paste → Run. Safe to run again.
select cron.unschedule(jobid) from cron.job where jobname = 'stashd-check-prices';
select cron.schedule('stashd-check-prices', '17 * * * *', $job$
  select net.http_post(
    url := 'https://fmwwzixstqlytalqwuda.supabase.co/functions/v1/clever-worker',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron')),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);
