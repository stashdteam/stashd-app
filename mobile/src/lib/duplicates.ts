import { supabase } from '@/lib/supabase';

/** A product link without what changes between shares: https/www, tracking parameters, #part, trailing slash. */
export function linkKey(u: string): string {
  try {
    const x = new URL(u.trim());
    return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch { return ''; }
}

export type Stashed = { id: string; board: string; bought: boolean };

/** Is this link already in my stash? The newest copy, with its board name. */
export async function findStashed(uid: string, url: string): Promise<Stashed | null> {
  const key = linkKey(url);
  if (!key || key.split('/').length < 2) return null; // a shop's home page isn't a product
  const pattern = '%' + key.replace(/[%_\\]/g, '\\$&') + '%';
  const r = await supabase.from('items').select('id, url, bought, board_id').eq('user_id', uid).ilike('url', pattern)
    .order('created_at', { ascending: false }).limit(10);
  const hit = (r.data || []).find((it) => it.url && linkKey(it.url) === key);
  if (!hit) return null;
  const b = hit.board_id ? await supabase.from('boards').select('name').eq('id', hit.board_id).maybeSingle() : null;
  return { id: hit.id, board: b?.data?.name || 'your stash', bought: !!hit.bought };
}
