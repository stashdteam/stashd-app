/**
 * Stashd report alerts: emails stashd.team@gmail.com whenever someone sends a report in Stashd.
 * The database (supabase/019_admin_alerts.sql) posts each new report here; this script sends the email
 * from the Gmail account it runs in. No password or API key is needed.
 *
 * One-time setup, signed in as stashd.team@gmail.com:
 *   1. script.google.com → New project. Name it "Stashd alerts".
 *   2. Delete what's there, paste this whole file, tap Save.
 *   3. In Supabase SQL Editor run:  select value from public.app_secrets where name = 'alert_key';
 *      Copy the value and paste it between the quotes of ALERT_KEY below. Save.
 *   4. Pick "testEmail" at the top, tap Run, allow the permissions. You should get a test email.
 *   5. Deploy → New deployment → type: Web app. Execute as: Me. Who has access: Anyone. Deploy.
 *      Copy the Web app URL (ends in /exec).
 *   6. In Supabase SQL Editor run (with your URL):
 *      insert into public.app_secrets (name, value) values ('alert_url', 'PASTE_URL_HERE')
 *        on conflict (name) do update set value = excluded.value;
 * After changing this file later: Deploy → Manage deployments → Edit → Version: New version → Deploy
 * (the address stays the same).
 */
var ALERT_KEY = '';                       // from app_secrets 'alert_key' (step 3)
var TO = 'stashd.team@gmail.com';

function doPost(e) {
  var d = {};
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out('bad request'); }
  if (!ALERT_KEY || d.key !== ALERT_KEY) return out('not allowed');
  var subject = String(d.subject || '[Stashd] New report').slice(0, 200);
  var body = String(d.body || '').slice(0, 20000);
  MailApp.sendEmail({ to: TO, subject: subject, body: body, name: 'Stashd reports' });
  return out('sent');
}

function out(text) { return ContentService.createTextOutput(text); }

function testEmail() {
  MailApp.sendEmail({ to: TO, subject: '[Stashd] Test alert', body: 'Report alerts are working. New reports will arrive here.', name: 'Stashd reports' });
}
