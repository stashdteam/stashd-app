import { supabase } from './supabase';

export type ReadResult = {
  ok: boolean; error?: string; title?: string; brand?: string; image_url?: string; images?: string[];
  price?: number | null; was_price?: number | null; currency?: string; sold_out?: boolean; sizes?: string[];
};

// Supabase Edge Function shown as "read-link" in the dashboard; its URL name is "clever-worker".
const READER_FN = 'clever-worker';

/** Ask Stashd's link reader for the product on this page (photo, title, store, price, sold out). */
export async function readLink(url: string): Promise<ReadResult> {
  try {
    const timeout = new Promise<null>((res) => setTimeout(() => res(null), 15000));
    const r = await Promise.race([supabase.functions.invoke(READER_FN, { body: { url } }), timeout]);
    if (!r) return { ok: false, error: 'timeout' };
    if (r.error) return { ok: false, error: 'error' };
    if (r.data?.ok) return r.data as ReadResult;
    return { ok: false, error: r.data?.error || 'no_product' };
  } catch {
    return { ok: false, error: 'error' };
  }
}

/** Currency guessed from the store address when the page doesn't say. */
export function currencyFromHost(url: string) {
  let h = '';
  try { h = new URL(url).hostname; } catch { return ''; }
  if (/\.eg$/.test(h)) return 'EGP';
  if (/\.co\.uk$|\.uk$/.test(h)) return 'GBP';
  if (/\.ae$/.test(h)) return 'AED';
  if (/\.sa$/.test(h)) return 'SAR';
  if (/\.kw$/.test(h)) return 'KWD';
  if (/\.qa$/.test(h)) return 'QAR';
  if (/\.(de|fr|es|it|nl|ie|at|be|pt|fi)$/.test(h)) return 'EUR';
  return '';
}

/** First link found in pasted text (Instagram/TikTok "Copy link" often adds words around it). */
export function findUrl(text: string) {
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  if (m) return m[0].replace(/[),.]+$/, '');
  const t = text.trim();
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? 'https://' + t : '';
}
