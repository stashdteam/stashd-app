-- 014: give the official Stashd account the reserved @stashd username.
-- "stashd" is on the reserved list (002_social.sql) so nobody else can pretend to be the brand,
-- which also blocks the official account in "Set up your profile". Run in the SQL Editor
-- (again if the account is ever deleted and made again). Safe to run more than once.
update public.profiles p
set username = 'stashd', name = coalesce(nullif(p.name, ''), 'Stashd')
from auth.users u
where u.id = p.id
  and lower(u.email) = 'stashd.team@gmail.com'   -- the official Stashd account
  and p.username is distinct from 'stashd';

select p.id, p.username, p.name, u.email
from public.profiles p join auth.users u on u.id = p.id
where lower(u.email) = 'stashd.team@gmail.com';
