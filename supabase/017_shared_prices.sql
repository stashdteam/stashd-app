-- Stashd: shared price updates.
-- Stores like Zara, H&M and Shein block Stashd's server, so the hourly check can't see their prices.
-- Phones can: when someone's Stashd app reads a product page (Add, Refresh, or the check when the app opens),
-- it sends the price here, and everyone who saved the SAME product (same link, same currency) gets the
-- new price and a price-drop / back-in-stock alert. Nobody sees whose phone read it.
-- Run once in Supabase: SQL Editor → + New query → paste all → Run. Safe to run again.

-- 1) Same product = same shop address + page path (no www, no ?query or #part, no trailing slash, lower case).
--    The app (src/lib/duplicates.ts linkKey) and the website (linkKey in app.js) use the same rule.
create or replace function public.link_key(u text)
returns text language sql immutable set search_path = '' as $$
  select nullif(rtrim(lower(regexp_replace(regexp_replace(coalesce(u, ''), '^\s*https?://(www\.)?', '', 'i'), '[?#].*$', '')), '/'), '')
$$;

alter table public.items add column if not exists link_key text generated always as (public.link_key(url)) stored;
create index if not exists items_link_key_idx on public.items (link_key) where not bought;

-- 2) Mark notifications made here, so only these get a push from the database
--    (the hourly check sends its own pushes).
alter table public.notifications add column if not exists via text;

-- 3) The phone reports what it read.
--    p_self = also update the caller's own items (the check when the app opens); Refresh and Add save their own item themselves.
create or replace function public.share_price(p_url text, p_price numeric, p_was numeric default null,
                                              p_currency text default null, p_sold_out boolean default null, p_self boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  k text := public.link_key(p_url);
  cur text := upper(left(coalesce(p_currency, ''), 3));
  it record; n int := 0; moved numeric; changed boolean;
begin
  if me is null or k is null or p_price is null or p_price <= 0 or p_price > 10000000 or length(cur) <> 3 then return 0; end if;
  -- Only someone who saved this product can report its price.
  if not exists (select 1 from public.items where user_id = me and link_key = k) then return 0; end if;

  for it in
    select * from public.items i
    where i.link_key = k and not i.bought and upper(coalesce(i.currency, '')) = cur
      and (p_self or i.user_id <> me)
      and not exists (select 1 from public.blocks b where (b.blocker_id = me and b.blocked_id = i.user_id) or (b.blocker_id = i.user_id and b.blocked_id = me))
  loop
    -- Ignore readings that look wrong (a price 70 % lower or 3 times higher is almost always a misread).
    if it.price is not null and it.price > 0 and (p_price < it.price * 0.3 or p_price > it.price * 3) then continue; end if;
    changed := false;
    if it.price is null or abs(it.price - p_price) >= 0.01 then
      changed := true;
      update public.items set
        prev_price = it.price, price = p_price, price_changed_at = now(),
        was_price = case when p_was is not null and p_was > p_price then p_was else it.price end,
        home_price = case when it.home_price is not null and it.price > 0 then round(it.home_price * p_price / it.price, 2) else it.home_price end
      where id = it.id;
      if it.price is not null and it.price > 0 then
        moved := abs(p_price - it.price) / it.price;
        if moved > 0.02 then
          insert into public.notifications (user_id, item_id, kind, old_price, new_price, currency, title, via)
          values (it.user_id, it.id, case when p_price < it.price then 'price_drop' else 'price_up' end, it.price, p_price, cur, it.title, 'shared');
        end if;
      end if;
    elsif p_was is not null and p_was > p_price and it.was_price is distinct from p_was then
      update public.items set was_price = p_was where id = it.id;
    end if;
    if p_sold_out is not null and p_sold_out is distinct from coalesce(it.sold_out, false) then
      changed := true;
      update public.items set sold_out = p_sold_out where id = it.id;
      insert into public.notifications (user_id, item_id, kind, new_price, currency, title, via)
      values (it.user_id, it.id, case when p_sold_out then 'sold_out' else 'back_in_stock' end, p_price, cur, it.title, 'shared');
    end if;
    update public.items set last_checked_at = now(), check_status = 'ok' where id = it.id;
    insert into public.price_history (item_id, price, currency, sold_out) values (it.id, p_price, cur, coalesce(p_sold_out, it.sold_out, false));
    if changed then n := n + 1; end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.share_price(text, numeric, numeric, text, boolean, boolean) from public, anon;
grant execute on function public.share_price(text, numeric, numeric, text, boolean, boolean) to authenticated;

-- 4) Push for alerts made by shared updates (same wording as the hourly check).
create or replace function public.push_price()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  fmt text; body text; msgs jsonb;
begin
  if new.via is distinct from 'shared' or new.kind not in ('price_drop', 'back_in_stock', 'price_up', 'sold_out') then return new; end if;
  if new.kind = 'price_up' or new.kind = 'sold_out' then return new; end if;   -- only good news buzzes the phone
  body := left(coalesce(new.title, 'An item in your stash'), 80);
  if new.kind = 'price_drop' then
    body := body || ': now ' || coalesce(new.currency || ' ', '') ||
      case when new.new_price = trunc(new.new_price) then to_char(new.new_price, 'FM999,999,999') else to_char(new.new_price, 'FM999,999,990.00') end ||
      ' (was ' || coalesce(new.currency || ' ', '') ||
      case when new.old_price = trunc(new.old_price) then to_char(new.old_price, 'FM999,999,999') else to_char(new.old_price, 'FM999,999,990.00') end || ')';
  end if;
  select jsonb_agg(jsonb_build_object('to', t.token, 'title', case when new.kind = 'price_drop' then 'Price drop ↓' else 'Back in stock!' end,
                                      'body', body, 'sound', 'default', 'data', jsonb_build_object('item_id', new.item_id)))
    into msgs from public.push_tokens t where t.user_id = new.user_id;
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb, body := msgs);
  end if;
  return new;
exception when others then
  return new;   -- a failed push never blocks the update
end;
$$;
drop trigger if exists notifications_push_price on public.notifications;
create trigger notifications_push_price after insert on public.notifications
  for each row execute function public.push_price();
