-- 013: share any item you can see, not only your own.
-- Works for items on your boards, boards shared with you (Can add or View only) and public boards.
-- Returns the item's link key, making one if it has none. Only the owner or a "Can add" member can stop a link.
-- Run once in the Supabase SQL Editor (after 012). Safe to run again.

create or replace function public.item_share_key(iid uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  tok uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to share' using errcode = '42501';
  end if;
  select i.share_token into tok
  from public.items i
  where i.id = iid
    and (i.user_id = (select auth.uid()) or public.board_role(i.board_id) is not null or public.board_is_public(i.board_id));
  if not found then
    raise exception 'Item not found' using errcode = 'P0002';
  end if;
  if tok is null then
    tok := gen_random_uuid();
    update public.items set share_token = tok where id = iid;
  end if;
  return tok;
end;
$$;
revoke execute on function public.item_share_key(uuid) from public;
grant execute on function public.item_share_key(uuid) to authenticated;
