-- 014: give the official Stashd account the reserved @stashd username.
-- "stashd" is on the reserved list (002_social.sql) so nobody else can pretend to be the brand,
-- which also blocks the official account in "Set up your profile".
-- Run once in the SQL Editor. Safe to run again. It also sets @stashd by itself if the
-- official account is ever deleted and made again.

create or replace function public.brand_username()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.username is null and exists (
    select 1 from auth.users u where u.id = new.id and lower(u.email) = 'stashd.team@gmail.com'
  ) then
    new.username := 'stashd';
    new.name := coalesce(nullif(new.name, ''), 'Stashd');
  end if;
  return new;
end;
$$;
-- Runs before profiles_username_rules (triggers run in name order).
drop trigger if exists profiles_brand_username on public.profiles;
create trigger profiles_brand_username before insert or update on public.profiles
  for each row execute function public.brand_username();

-- The account as it is now.
update public.profiles p
set username = 'stashd', name = coalesce(nullif(p.name, ''), 'Stashd')
from auth.users u
where u.id = p.id and lower(u.email) = 'stashd.team@gmail.com' and p.username is null;

select p.id, p.username, p.name, u.email
from public.profiles p join auth.users u on u.id = p.id
where lower(u.email) = 'stashd.team@gmail.com';
