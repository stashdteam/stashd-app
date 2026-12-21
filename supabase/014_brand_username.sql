-- 014: give the official Stashd account the reserved @stashd username.
-- "stashd" is on the reserved list (002_social.sql) so nobody else can pretend to be the brand,
-- which also blocks the official account in "Set up your profile". Run once in the SQL Editor.
update public.profiles
set username = 'stashd', name = coalesce(nullif(name, ''), 'Stashd')
where id = 'd6dcfd4b-e219-4ce7-98b7-3d4c957c9907'   -- the official Stashd account
  and username is null;

select id, username, name from public.profiles where id = 'd6dcfd4b-e219-4ce7-98b7-3d4c957c9907';
