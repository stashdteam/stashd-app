import type { Item } from './data';
import { convert } from './rates';
import type { ReadResult } from './reader';
import { supabase } from './supabase';

export type Change = { kind: 'price_drop' | 'price_up' | 'back_in_stock' | 'sold_out'; old_price?: number; new_price?: number };
export type RefreshResult = { status: string; item: Partial<Item>; changes: Change[] };

const READER_FN = 'clever-worker';
export const STATUS: Record<string, string> = {
  blocked: 'This store blocks automatic checks, so the price stays as saved. Type the new price if it changed.',
  no_product: 'Couldn\'t find the price on the page right now.',
  unreachable: 'Couldn\'t open the store page right now.',
  other_currency: 'The store showed prices for another country, so the price stays as saved.',
};

/** Ask the server to re-check one item's price and stock (it saves the result and price history). */
export async function refreshOnServer(itemId: string): Promise<RefreshResult | { problem: string }> {
  try {
    const timeout = new Promise<null>((res) => setTimeout(() => res(null), 20000));
    const r = await Promise.race([supabase.functions.invoke(READER_FN, { body: { action: 'refresh', item_id: itemId } }), timeout]);
    if (!r) return { problem: 'The store took too long to answer.' };
    if (r.error || !r.data?.ok) return { problem: 'Couldn\'t check right now. Try again later.' };
    return r.data as RefreshResult;
  } catch {
    return { problem: 'No connection. Check your internet and try again.' };
  }
}

/**
 * For stores that block servers: use what the phone read from the page and save the changes
 * the same way the server would (old price kept, change date, converted price).
 */
export async function applyPhoneRead(it: Item, r: ReadResult, mine: string): Promise<RefreshResult | null> {
  if (!r.ok || r.price == null) return null;
  const now = new Date().toISOString();
  const changes: Change[] = [];
  const patch: Partial<Item> & { last_checked_at: string } = { last_checked_at: now };
  const sameCur = !r.currency || !it.currency || r.currency === it.currency;
  if (sameCur && it.price != null && Number(r.price) !== Number(it.price)) {
    const moved = Math.abs(Number(r.price) - Number(it.price)) / Number(it.price);
    patch.prev_price = it.price; patch.price = r.price; patch.price_changed_at = now;
    if (r.was_price != null) patch.was_price = r.was_price;
    if (moved > 0.02) changes.push({ kind: r.price < Number(it.price) ? 'price_drop' : 'price_up', old_price: Number(it.price), new_price: r.price });
    if (it.currency && it.currency !== mine) {
      const home = await convert(r.price, it.currency, mine);
      if (home != null) { patch.home_price = home; patch.home_currency = mine; }
    }
  } else if (it.price == null) {
    patch.price = r.price; patch.currency = r.currency || it.currency;
  }
  if (r.sold_out != null && !!r.sold_out !== it.sold_out) {
    patch.sold_out = !!r.sold_out;
    changes.push({ kind: r.sold_out ? 'sold_out' : 'back_in_stock' });
  }
  const u = await supabase.from('items').update(patch).eq('id', it.id).select('*').single();
  if (u.error) return null;
  return { status: 'ok', item: u.data as Item, changes };
}

export function changeText(c: Change, money: (n?: number) => string) {
  return c.kind === 'price_drop' ? `Price dropped to ${money(c.new_price)} (was ${money(c.old_price)})`
    : c.kind === 'price_up' ? `Price went up to ${money(c.new_price)} (was ${money(c.old_price)})`
    : c.kind === 'back_in_stock' ? 'Back in stock!' : 'Now sold out';
}

export function ago(iso?: string | null) {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
}
