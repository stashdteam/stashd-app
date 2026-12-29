import { supabase } from './supabase';
import { friendly } from './validate';

export type ReportKind = 'profile' | 'board' | 'item';
export const REASONS: [string, string][] = [
  ['spam', 'Spam'],
  ['nudity', 'Nudity or sexual content'],
  ['hate', 'Hate speech or symbols'],
  ['harassment', 'Bullying or harassment'],
  ['scam', 'Scam or fake'],
  ['other', 'Something else'],
];

/** Send a report. The database fills in whose it is and pings the Stashd team. */
export async function report(kind: ReportKind, targetId: string, reason: string, note?: string) {
  const r = await supabase.from('reports').insert({ kind, target_id: targetId, reason, note: note?.trim() || null });
  if (r.error) return /42P01|relation .*reports/.test(r.error.message) ? 'Reporting isn\'t switched on yet.' : friendly(r.error);
  return '';
}

// People I blocked or who blocked me, kept for this session (search, Explore and profiles hide them).
let cache: Map<string, boolean> | null = null;
export async function blockMap(force = false) {
  if (cache && !force) return cache;
  const r = await supabase.rpc('my_blocks');
  cache = new Map(((r.data || []) as { user_id: string; i_blocked: boolean }[]).map((x) => [x.user_id, x.i_blocked]));
  return cache;
}
export const forgetBlocks = () => { cache = null; };

/** Drop anything owned by someone on either side of a block. */
export async function withoutBlocked<T>(rows: T[], owner: (row: T) => string | undefined | null) {
  const m = await blockMap();
  return m.size ? rows.filter((x) => !m.has(owner(x) || '')) : rows;
}

export async function setBlock(me: string, them: string, on: boolean) {
  const r = on
    ? await supabase.from('blocks').insert({ blocker_id: me, blocked_id: them })
    : await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', them);
  cache = null;
  if (r.error && !/duplicate/.test(r.error.message)) return r.error.message;
  return '';
}

export async function blockedPeople(me: string) {
  const r = await supabase.from('blocks').select('blocked_id, p:profiles!blocks_blocked_id_fkey(id, username, name)').eq('blocker_id', me).order('created_at', { ascending: false });
  return ((r.data || []) as unknown as { p: { id: string; username: string | null; name: string | null } | null }[]).map((x) => x.p).filter((p) => !!p) as { id: string; username: string | null; name: string | null }[];
}
