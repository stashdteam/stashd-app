import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { supabase } from '@/lib/supabase';

/**
 * "Something wrong?" reports (supabase/018_issue_reports.sql). SAME WORDS AS THE WEBSITE
 * (`ISSUE_PROBLEMS`, `openIssue()` in app.js): change both together.
 */
export const PROBLEMS = [
  ['price', 'Wrong price'],
  ['old_price', 'Wrong old price / sale'],
  ['photos', 'Wrong or missing photos'],
  ['name', 'Wrong name'],
  ['stock', 'Wrong sold out / in stock'],
  ['other', 'Something else'],
] as const;
export type Problem = (typeof PROBLEMS)[number][0];

export const STATUS: Record<string, string> = {
  new: 'New', looking: 'Looking into it', need_info: 'Need more info', fixed: 'Fixed', wont_fix: "Won't fix",
};

/** What Stashd read, kept with the report. */
export type ReadSnapshot = {
  title?: string | null; brand?: string | null; price?: number | null; currency?: string | null;
  was_price?: number | null; sold_out?: boolean | null; images?: string[] | null; image_url?: string | null;
};

/** Decodes the phone's page report ("STASHDCHECK" + base64 JSON). */
export function decodePageReport(r: string): unknown {
  if (!r || !r.startsWith('STASHDCHECK')) return r ? { raw: r.slice(0, 20000) } : null;
  try { return JSON.parse(decodeURIComponent(escape(atob(r.slice('STASHDCHECK'.length))))); }
  catch { return { raw: r.slice(0, 20000) }; }
}

export function storeOf(url: string, brand?: string | null) {
  if (brand) return brand;
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
}

export async function sendIssue(o: {
  url: string; itemId?: string | null; problems: Problem[]; expected?: string; note?: string;
  read?: ReadSnapshot | null; page?: unknown;
}) {
  const read = o.read ? { ...o.read, images: (o.read.images || []).slice(0, 12) } : null;
  return supabase.from('issue_reports').insert({
    url: o.url.slice(0, 1999),
    item_id: o.itemId || null,
    store: storeOf(o.url, o.read?.brand),
    problems: o.problems.length ? o.problems : ['other'],
    expected: o.expected?.trim().slice(0, 190) || null,
    note: o.note?.trim().slice(0, 1990) || null,
    read,
    page: o.page ?? null,
    device: `${Platform.OS} ${Constants.expoConfig?.version ?? ''}`.trim(),
  });
}

/** Hand-off from Add / item screen to the report screen (photo lists are too long for route params). */
type Draft = { url: string; itemId?: string | null; read?: ReadSnapshot | null; problems?: Problem[] };
let draft: Draft | null = null;
export function openIssueDraft(d: Draft) { draft = d; }
export function takeIssueDraft() { const d = draft; draft = null; return d; }
