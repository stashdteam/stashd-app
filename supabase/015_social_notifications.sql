-- 015: social notifications (Activity tab), next to the price and stock ones.
--   follow        "@laila.etman started following you"
--   board_save    "@laila.etman saved your board Outfits"
--   board_invite  "@laila.etman is now sharing Outfits with you"
-- Made by the database itself, so the phone app and the website both get them.
-- Phones with notifications on also get a push (sent through Expo with pg_net).
-- Run once in the SQL Editor (after 005, 007, 011). Safe to run again.

alter table public.notifications add column if not exists actor_id uuid references public.profiles (id) on delete cascade;
alter table public.notifications add column if not exists board_id uuid references public.boards (id) on delete cascade;
alter table public.notifications add column if not exists role text;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('price_drop', 'price_up', 'back_in_stock', 'sold_out', 'follow', 'board_save', 'board_invite'));

-- Push to the person's phones (only if they turned notifications on in the app).
create or replace function public.push_social()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text; bname text; body text; path text; msgs jsonb;
begin
  if new.kind not in ('follow', 'board_save', 'board_invite') then return new; end if;
  select '@' || coalesce(p.username, p.name, 'someone') into who from public.profiles p where p.id = new.actor_id;
  select b.name into bname from public.boards b where b.id = new.board_id;
  body := case new.kind
    when 'follow' then who || ' started following you'
    when 'board_save' then who || ' saved your board ' || coalesce(bname, '')
    else who || ' is now sharing ' || coalesce(bname, 'a board') || ' with you' end;
  path := case new.kind
    when 'follow' then '/u/' || coalesce((select username from public.profiles where id = new.actor_id), '')
    else '/?board=' || new.board_id end;
  select jsonb_agg(jsonb_build_object('to', t.token, 'title', 'Stashd', 'body', body, 'sound', 'default',
                                      'data', jsonb_build_object('path', path)))
    into msgs from public.push_tokens t where t.user_id = new.user_id;
  if msgs is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      body := msgs);
  end if;
  return new;
exception when others then
  return new;   -- a failed push never blocks the follow, save or invite
end;
$$;
drop trigger if exists notifications_push_social on public.notifications;
create trigger notifications_push_social after insert on public.notifications
  for each row execute function public.push_social();

-- Someone followed you.
create or replace function public.note_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where user_id = new.following_id and actor_id = new.follower_id and kind = 'follow';
  insert into public.notifications (user_id, actor_id, kind) values (new.following_id, new.follower_id, 'follow');
  return new;
end;
$$;
drop trigger if exists follows_notify on public.follows;
create trigger follows_notify after insert on public.follows for each row execute function public.note_follow();

-- Someone saved your public board.
create or replace function public.note_board_save()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select b.user_id into owner from public.boards b where b.id = new.board_id;
  if owner is null or owner = new.user_id then return new; end if;
  delete from public.notifications where user_id = owner and actor_id = new.user_id and board_id = new.board_id and kind = 'board_save';
  insert into public.notifications (user_id, actor_id, board_id, kind, title)
    select owner, new.user_id, new.board_id, 'board_save', b.name from public.boards b where b.id = new.board_id;
  return new;
end;
$$;
drop trigger if exists board_saves_notify on public.board_saves;
create trigger board_saves_notify after insert on public.board_saves for each row execute function public.note_board_save();

-- Someone added you to their board (Can add or View only).
create or replace function public.note_board_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select b.user_id into owner from public.boards b where b.id = new.board_id;
  if owner is null or owner = new.user_id then return new; end if;
  delete from public.notifications where user_id = new.user_id and board_id = new.board_id and kind = 'board_invite';
  insert into public.notifications (user_id, actor_id, board_id, kind, role, title)
    select new.user_id, owner, new.board_id, 'board_invite', new.role, b.name from public.boards b where b.id = new.board_id;
  return new;
end;
$$;
drop trigger if exists board_members_notify on public.board_members;
create trigger board_members_notify after insert on public.board_members for each row execute function public.note_board_invite();
