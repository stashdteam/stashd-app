-- 016: Report and Block (App Store guideline 1.2, Google Play user-generated content policy).
--   reports  "Report this board / profile / item" with a reason. Each new report sends a push
--            to the official @stashd account so it can be looked at within 24 hours.
--   blocks   "Block @someone": follows both ways are removed, they leave each other's boards,
--            and neither can follow, invite or save the other's boards again until unblocked.
-- Run once in the SQL Editor (after 015). Safe to run again.
--
-- Reviewing reports (Table Editor > reports, newest first). To act on one:
--   remove a board:   delete from public.boards where id = '<target_id>';
--   remove an item:   delete from public.items  where id = '<target_id>';
--   ban an account:   Authentication > Users > the user > Delete user
--   then:             update public.reports set status = 'removed' where id = '<report id>';
--   or dismiss:       update public.reports set status = 'dismissed' where id = '<report id>';

-- ---------- blocks ----------
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
grant select, insert, delete on public.blocks to authenticated;

drop policy if exists "blocks: read own" on public.blocks;
create policy "blocks: read own" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "blocks: add own" on public.blocks;
create policy "blocks: add own" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
drop policy if exists "blocks: remove own" on public.blocks;
create policy "blocks: remove own" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- Is there a block between two people (either way)?
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke execute on function public.blocked_between(uuid, uuid) from public;
grant execute on function public.blocked_between(uuid, uuid) to authenticated;

-- Everyone I blocked or who blocked me (the app hides them in search, Explore and profiles).
-- "i_blocked" is true when I'm the one who blocked, so the app can offer Unblock.
create or replace function public.my_blocks()
returns table (user_id uuid, i_blocked boolean) language sql stable security definer set search_path = '' as $$
  select blocked_id, true from public.blocks where blocker_id = auth.uid()
  union
  select blocker_id, false from public.blocks where blocked_id = auth.uid()
    and blocker_id not in (select blocked_id from public.blocks where blocker_id = auth.uid());
$$;
revoke execute on function public.my_blocks() from public;
grant execute on function public.my_blocks() to authenticated;

-- When someone is blocked: cut every link between the two accounts.
create or replace function public.apply_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
    where (follower_id = new.blocker_id and following_id = new.blocked_id)
       or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.board_members m using public.boards b
    where m.board_id = b.id
      and ((b.user_id = new.blocker_id and m.user_id = new.blocked_id)
        or (b.user_id = new.blocked_id and m.user_id = new.blocker_id));
  delete from public.board_saves s using public.boards b
    where s.board_id = b.id
      and ((b.user_id = new.blocker_id and s.user_id = new.blocked_id)
        or (b.user_id = new.blocked_id and s.user_id = new.blocker_id));
  delete from public.notifications
    where (user_id = new.blocker_id and actor_id = new.blocked_id)
       or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end;
$$;
drop trigger if exists blocks_apply on public.blocks;
create trigger blocks_apply after insert on public.blocks for each row execute function public.apply_block();

-- Stop new follows, invites and saves between blocked people.
create or replace function public.refuse_blocked()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid; b uuid;
begin
  if tg_table_name = 'follows' then
    a := new.follower_id; b := new.following_id;
  else
    a := new.user_id; select bo.user_id into b from public.boards bo where bo.id = new.board_id;
  end if;
  if a is not null and b is not null and public.blocked_between(a, b) then
    raise exception 'blocked' using errcode = '42501', hint = 'One of you has blocked the other.';
  end if;
  return new;
end;
$$;
drop trigger if exists follows_refuse_blocked on public.follows;
create trigger follows_refuse_blocked before insert on public.follows for each row execute function public.refuse_blocked();
drop trigger if exists board_members_refuse_blocked on public.board_members;
create trigger board_members_refuse_blocked before insert on public.board_members for each row execute function public.refuse_blocked();
drop trigger if exists board_saves_refuse_blocked on public.board_saves;
create trigger board_saves_refuse_blocked before insert on public.board_saves for each row execute function public.refuse_blocked();

-- ---------- reports ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('profile', 'board', 'item')),
  target_id uuid not null,
  target_user uuid references public.profiles (id) on delete set null,   -- filled in by the database
  target_name text,                                                       -- board name, item name or @username
  reason text not null check (reason in ('spam', 'nudity', 'hate', 'harassment', 'scam', 'other')),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists reports_open_idx on public.reports (status, created_at desc);
alter table public.reports enable row level security;
grant select, insert on public.reports to authenticated;

drop policy if exists "reports: add own" on public.reports;
create policy "reports: add own" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
drop policy if exists "reports: read own" on public.reports;
create policy "reports: read own" on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

-- Fill in whose content it is and its name (the reporter can't fake these), keep status 'open'.
create or replace function public.fill_report()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.status := 'open';
  if new.kind = 'profile' then
    select p.id, '@' || coalesce(p.username, p.name) into new.target_user, new.target_name from public.profiles p where p.id = new.target_id;
  elsif new.kind = 'board' then
    select b.user_id, b.name into new.target_user, new.target_name from public.boards b where b.id = new.target_id;
  else
    select i.user_id, i.title into new.target_user, new.target_name from public.items i where i.id = new.target_id;
  end if;
  if new.target_user is null then raise exception 'Nothing to report here.' using errcode = 'P0002'; end if;
  if new.target_user = new.reporter_id then raise exception 'You can''t report your own %.', new.kind using errcode = '22023'; end if;
  return new;
end;
$$;
drop trigger if exists reports_fill on public.reports;
create trigger reports_fill before insert on public.reports for each row execute function public.fill_report();

-- Push to the official @stashd account's phones: "New report: board Outfits (spam)".
create or replace function public.push_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', t.token, 'title', 'New report',
           'body', new.kind || ' ' || coalesce(new.target_name, '') || ' (' || new.reason || ')', 'sound', 'default'))
    into msgs
    from public.push_tokens t join public.profiles p on p.id = t.user_id
    where p.username = 'stashd';
  if msgs is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      body := msgs);
  end if;
  return new;
exception when others then
  return new;   -- a failed push never loses the report
end;
$$;
drop trigger if exists reports_push on public.reports;
create trigger reports_push after insert on public.reports for each row execute function public.push_report();

select 'blocks' as made, count(*) from public.blocks
union all select 'reports', count(*) from public.reports;
