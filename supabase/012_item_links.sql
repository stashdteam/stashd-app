-- 012: share one item by link (phone app + website).
-- The item's owner (or a board editor) turns on a link key; anyone with ?i=<item>&k=<key> can view
-- the item (no note, no personal totals). Items on public boards open without a key.
-- Run once in the Supabase SQL Editor. Safe to run again.

alter table public.items add column if not exists share_token uuid;

create or replace function public.shared_item(iid uuid, k uuid default null)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'item', json_build_object(
      'id', i.id, 'user_id', i.user_id, 'board_id', i.board_id, 'url', i.url, 'title', i.title, 'brand', i.brand,
      'image_url', i.image_url, 'images', i.images, 'price', i.price, 'was_price', i.was_price, 'currency', i.currency,
      'size', i.size, 'sizes', i.sizes, 'sold_out', i.sold_out, 'created_at', i.created_at),
    'board', case when b.visibility = 'public' then json_build_object('id', b.id, 'name', b.name) end,
    'owner', (select json_build_object('id', p.id, 'username', p.username, 'name', p.name) from public.profiles p where p.id = i.user_id))
  from public.items i
  left join public.boards b on b.id = i.board_id
  where i.id = iid
    and ((i.share_token is not null and i.share_token = k) or b.visibility = 'public');
$$;
revoke execute on function public.shared_item(uuid, uuid) from public;
grant execute on function public.shared_item(uuid, uuid) to anon, authenticated;
