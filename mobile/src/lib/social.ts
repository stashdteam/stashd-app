// People, follows, public boards and saved boards: the same tables and rules as the website.
import * as Crypto from 'expo-crypto';
import { Platform, Share } from 'react-native';

import { WEBSITE } from './config';
import type { Item } from './data';
import { convert } from './rates';
import { withoutBlocked } from './safety';
import { supabase } from './supabase';

export type Person = { id: string; username: string | null; name: string | null };
export type PubBoard = {
  id: string; name: string; user_id: string; visibility?: string; save_count?: number;
  link_token?: string | null; created_at?: string;
};
export type Cover = { n: number; imgs: string[] };
export type Role = 'owner' | 'editor' | 'viewer';

const NOBODY = '00000000-0000-0000-0000-000000000000';

/** Search text that is safe inside a PostgREST `or()` filter. */
export function cleanQuery(v: string) {
  return v.trim().replace(/^@/, '').replace(/[,()%*\\]/g, '');
}

export async function searchPeople(q: string, me?: string, limit = 8) {
  const v = cleanQuery(q);
  if (v.length < 2) return [] as Person[];
  const r = await supabase.from('profiles').select('id, username, name').not('username', 'is', null)
    .neq('id', me || NOBODY).or(`username.ilike.${v.toLowerCase()}%,name.ilike.%${v}%`).limit(limit);
  return me ? withoutBlocked((r.data || []) as Person[], (p) => p.id) : (r.data || []) as Person[];
}

export async function searchBoards(q: string) {
  const v = cleanQuery(q);
  if (v.length < 2) return [] as PubBoard[];
  const r = await supabase.from('boards').select('id, name, user_id, save_count').eq('visibility', 'public')
    .ilike('name', `%${v}%`).order('save_count', { ascending: false }).limit(12);
  return withoutBlocked((r.data || []) as PubBoard[], (b) => b.user_id);
}

/** Most-saved public boards from other people that have at least one item. */
export async function popularBoards(me?: string) {
  const r = await supabase.from('boards').select('id, name, user_id, save_count, created_at').eq('visibility', 'public')
    .neq('user_id', me || NOBODY).order('save_count', { ascending: false }).order('created_at', { ascending: false }).limit(40);
  if (r.error) throw r.error;
  const boards = me ? await withoutBlocked((r.data || []) as PubBoard[], (b) => b.user_id) : (r.data || []) as PubBoard[];
  const covers = await boardCovers(boards.map((b) => b.id));
  const shown = boards.filter((b) => covers[b.id]?.n);
  const owners = await peopleById(shown.map((b) => b.user_id));
  return { boards: shown, covers, owners };
}

/** Up to 3 photos and the item count for each board. */
export async function boardCovers(ids: string[]) {
  const m: Record<string, Cover> = {};
  if (!ids.length) return m;
  const r = await supabase.from('items').select('board_id, image_url, created_at').in('board_id', ids)
    .order('created_at', { ascending: false }).limit(1000);
  for (const i of (r.data || []) as { board_id: string; image_url: string | null }[]) {
    const c = m[i.board_id] || (m[i.board_id] = { n: 0, imgs: [] });
    c.n++;
    if (c.imgs.length < 3 && i.image_url && /^https:\/\//.test(i.image_url)) c.imgs.push(i.image_url);
  }
  return m;
}

export async function peopleById(ids: string[]) {
  const out: Record<string, Person> = {};
  const uniq = [...new Set(ids)];
  if (!uniq.length) return out;
  const r = await supabase.from('profiles').select('id, username, name').in('id', uniq);
  for (const p of (r.data || []) as Person[]) out[p.id] = p;
  return out;
}

/** Follow lists: who follows `id`, or who `id` follows. */
export async function followList(id: string, kind: 'followers' | 'following') {
  const followers = kind === 'followers';
  const r = await supabase.from('follows')
    .select(followers ? 'p:profiles!follows_follower_id_fkey(id, username, name)' : 'p:profiles!follows_following_id_fkey(id, username, name)')
    .eq(followers ? 'following_id' : 'follower_id', id).order('created_at', { ascending: false }).limit(200);
  if (r.error) throw r.error;
  return ((r.data || []) as unknown as { p: Person | null }[]).map((x) => x.p).filter((p): p is Person => !!p?.username);
}

export async function followCounts(id: string) {
  const [a, b] = await Promise.all([
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', id),
    supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', id),
  ]);
  return { followers: a.count || 0, following: b.count || 0 };
}

export async function setFollow(me: string, them: string, on: boolean) {
  const r = on
    ? await supabase.from('follows').insert({ follower_id: me, following_id: them })
    : await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', them);
  return r.error;
}

export async function isSaved(me: string, boardId: string) {
  const r = await supabase.from('board_saves').select('board_id').eq('user_id', me).eq('board_id', boardId).maybeSingle();
  return !!r.data;
}

export async function setSaved(me: string, boardId: string, on: boolean) {
  const r = on
    ? await supabase.from('board_saves').insert({ user_id: me, board_id: boardId })
    : await supabase.from('board_saves').delete().eq('user_id', me).eq('board_id', boardId);
  return r.error;
}

/** A board opened from Explore, a profile or a share link (public, or private with the link key). */
export type SharedBoard = { board: PubBoard; owner: Person | null; items: Item[] };
export async function openSharedBoard(id: string, key?: string | null) {
  const r = await supabase.rpc('shared_board', { bid: id, k: key || null });
  if (r.error || !r.data) return null;
  return r.data as SharedBoard;
}

/** Boards other people shared with me, with my role. */
export async function sharedWithMe(me: string) {
  const r = await supabase.from('board_members')
    .select('role, b:boards(id, name, user_id, visibility, link_token, save_count, created_at)').eq('user_id', me);
  return ((r.data || []) as unknown as { role: Role; b: PubBoard | null }[])
    .filter((x) => x.b).map((x) => ({ ...(x.b as PubBoard), role: x.role }));
}

export type Member = { user_id: string; role: 'viewer' | 'editor'; p: Person };
export async function boardMembers(boardId: string) {
  const r = await supabase.from('board_members').select('user_id, role, created_at, p:profiles(id, username, name)')
    .eq('board_id', boardId).order('created_at');
  return ((r.data || []) as unknown as Member[]).filter((m) => m.p);
}

export const profileLink = (username: string) => `${WEBSITE}?u=${encodeURIComponent(username)}`;
export function boardLink(b: { id: string; visibility?: string; link_token?: string | null }) {
  return `${WEBSITE}?b=${b.id}${b.visibility !== 'public' && b.link_token ? '&k=' + b.link_token : ''}`;
}

/** Link to one item. Items on public boards open without a key, but the key always works. */
export function itemLink(it: { id: string; share_token?: string | null }) {
  return `${WEBSITE}?i=${it.id}${it.share_token ? '&k=' + it.share_token : ''}`;
}

/**
 * Get a link to any item I can see (mine, a board shared with me, or a public board) and open the share sheet.
 * Returns the link key, or throws if a link couldn't be made.
 */
export async function shareItemLink(it: Item, signedIn: boolean) {
  let token = it.share_token ?? null;
  if (!token && signedIn) {
    const r = await supabase.rpc('item_share_key', { iid: it.id });
    if (r.error) {
      // Database step 013 not run yet: own items can still make a key the old way.
      if (r.error.code !== 'PGRST202') throw r.error;
      token = Crypto.randomUUID();
      const u = await supabase.from('items').update({ share_token: token }).eq('id', it.id).select('id');
      if (u.error) throw u.error;
      if (!u.data?.length) throw new Error('Only the owner can share this item for now.');
    } else token = r.data as string;
  }
  await shareLink(itemLink({ id: it.id, share_token: token }), [it.brand, it.title].filter(Boolean).join(' · ') || 'Found on Stashd');
  return token;
}

/** Opens the phone's share sheet with a link. */
export async function shareLink(url: string, title: string) {
  try { await Share.share(Platform.OS === 'ios' ? { url, message: title } : { message: `${title}\n${url}`, title }); } catch { /* closed */ }
}

export const initial = (p?: { name?: string | null; username?: string | null } | null) =>
  ((p?.name || p?.username || '?').trim().charAt(0) || '?').toUpperCase();

// Items opened from someone else's board are passed to the read-only item view through here.
const viewing = new Map<string, Item>();
export const rememberItem = (it: Item) => viewing.set(it.id, it);
export const recalledItem = (id: string) => viewing.get(id);

/** Copy an item into one of my boards without re-reading the link (notes stay private). */
export async function copyItem(src: Item & { user_id?: string }, me: string, boardId: string | null, mine: string) {
  let home = src.home_currency === mine ? src.home_price : null;
  if (home == null && src.price != null && src.currency && src.currency !== mine) home = await convert(Number(src.price), src.currency, mine);
  const r = await supabase.from('items').insert({
    user_id: me, board_id: boardId, url: src.url, title: src.title, brand: src.brand, image_url: src.image_url, images: src.images || [],
    price: src.price, was_price: src.was_price, currency: src.currency, home_price: home, home_currency: home != null ? mine : null,
    size: src.size || null, sizes: src.sizes || [], note: src.user_id === me ? src.note : null, sold_out: !!src.sold_out, bought: false, in_budget: true,
  });
  return r.error;
}
