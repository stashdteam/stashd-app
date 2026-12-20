import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useAuth, useCurrency } from './auth';
import { getRates } from './rates';
import { supabase } from './supabase';

export type Board = { id: string; name: string; in_budget: boolean; budget: number | null; visibility: string; link_token?: string | null };
/** A board someone else shared with me, with my role on it. */
export type SharedBoardRow = { id: string; name: string; user_id: string; visibility?: string; role: 'editor' | 'viewer'; owner?: string | null };
export type Item = {
  id: string; board_id: string | null; url: string | null; title: string | null; brand: string | null;
  image_url: string | null; images: string[]; price: number | null; was_price: number | null; currency: string | null;
  home_price: number | null; home_currency: string | null; size: string | null; sizes: string[]; note: string | null;
  user_id?: string; sold_out: boolean; bought: boolean; in_budget: boolean; created_at: string; price_changed_at: string | null; prev_price: number | null;
  last_checked_at?: string | null; check_status?: string | null; share_token?: string | null;
};

/** My own boards and items, re-read whenever the screen comes back into view. */
export function useStash() {
  const { session } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [shared, setShared] = useState<SharedBoardRow[]>([]);
  const [sharedItems, setSharedItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const uid = session?.user.id;

  const load = useCallback(async () => {
    if (!uid) return;
    setError('');
    const [b, i, m] = await Promise.all([
      supabase.from('boards').select('id, name, in_budget, budget, visibility, link_token').eq('user_id', uid).order('created_at'),
      supabase.from('items').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('board_members').select('role, b:boards(id, name, user_id, visibility)').eq('user_id', uid),
    ]);
    if (b.error || i.error) setError('Couldn\'t load your stash. Pull down to try again.');
    else { setBoards(b.data as Board[]); setItems(i.data as Item[]); }
    // Boards shared with me, and everything on them (not only what I added).
    type Row = { role: 'editor' | 'viewer'; b: { id: string; name: string; user_id: string; visibility: string } | null };
    const sh = ((m.data || []) as unknown as Row[]).filter((x) => x.b)
      .map((x) => ({ id: x.b!.id, name: x.b!.name, user_id: x.b!.user_id, visibility: x.b!.visibility, role: x.role, owner: null as string | null }));
    if (sh.length) {
      const [si, ow] = await Promise.all([
        supabase.from('items').select('*').in('board_id', sh.map((x) => x.id)).order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, username').in('id', [...new Set(sh.map((x) => x.user_id))]),
      ]);
      const names = new Map(((ow.data || []) as { id: string; username: string | null }[]).map((p) => [p.id, p.username]));
      sh.forEach((x) => { x.owner = names.get(x.user_id) ?? null; });
      setSharedItems((si.data as Item[]) || []);
    } else setSharedItems([]);
    setShared(sh);
    setLoading(false);
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { boards, items, shared, sharedItems, loading, error, reload: load };
}

/** An item's price in my currency, or null if it can't be converted yet. */
export function useHomeAmount() {
  const mine = useCurrency();
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  // Today's rates for prices saved in another currency (e.g. after you change your currency).
  useEffect(() => { let on = true; getRates(mine).then((r) => on && setRates(r)); return () => { on = false; }; }, [mine]);
  return useCallback((it: Item) => {
    if (it.price == null) return null;
    if (!it.currency || it.currency === mine) return Number(it.price);
    if (it.home_currency === mine && it.home_price != null) return Number(it.home_price);
    const r = rates?.[it.currency];
    return r ? Math.round((Number(it.price) / r) * 100) / 100 : null;
  }, [mine, rates]);
}

export function money(n: number | null | undefined, cur?: string | null, whole = false) {
  if (n == null) return '';
  const v = Number(n).toLocaleString('en-US', { maximumFractionDigits: whole ? 0 : 2 });
  return (cur ? cur + ' ' : '') + v;
}

export function percentOff(it: Item) {
  if (it.price == null || it.was_price == null || Number(it.was_price) <= Number(it.price)) return 0;
  return Math.round((1 - Number(it.price) / Number(it.was_price)) * 100);
}
