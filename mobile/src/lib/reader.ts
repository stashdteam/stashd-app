import { supabase } from './supabase';

export type ReadResult = {
  ok: boolean; error?: string; title?: string; brand?: string; image_url?: string; images?: string[];
  price?: number | null; was_price?: number | null; currency?: string; sold_out?: boolean; sizes?: string[];
  /** The store showed its sign-in page instead of the product (Temu): only the photo could be read. */
  login?: boolean;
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

/** Best product link in pasted or shared text. Store apps (Zara, Farfetch, H&M, Selfridges, The RealReal…)
 * and Instagram/TikTok usually send words plus a link, sometimes without "https://". */
export function findUrl(text: string) {
  const links = (text.match(/https?:\/\/[^\s<>"'\u201c\u201d]+/gi) || []).map((u) => u.replace(/[),.;!?\]]+$/, ''));
  if (!links.length) {
    const bare = text.match(/(?:^|\s)((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"']*)/i);
    if (bare) links.push('https://' + bare[1].replace(/[),.;!?\]]+$/, ''));
  }
  // Prefer a store page over a social/short link when the text has several.
  const social = /(^|\.)(instagram\.com|tiktok\.com|facebook\.com|fb\.me|t\.co|bit\.ly)$/i;
  const host = (u: string) => { try { return new URL(u).hostname; } catch { return ''; } };
  return links.find((u) => host(u) && !social.test(host(u))) || links.find((u) => host(u)) || '';
}

/**
 * Stores that show each country its own prices and currency. The server reads them from abroad,
 * so for these the price read on the phone (the shopper's own country) is the one to keep.
 */
/** Shein links open Shein's international site, which always shows US dollars (whatever country the Shein app is set to). */
export function isShein(url?: string | null) {
  try { return /(^|\.)shein\.com$/i.test(new URL(String(url)).hostname); } catch { return false; }
}
export const sheinNote = (mine: string) =>
  `Shein links always show prices in US dollars, so Stashd saves the USD price and converts it to your currency${mine && mine !== 'USD' ? ` (${mine})` : ''}.`;

/** Temu links carry the product's photos (thumb_url, share_img), also inside a sign-in page's ?from=. */
export function temuPhotos(url: string): string[] {
  try {
    let u = new URL(url);
    if (!/(^|\.)temu\.com$/i.test(u.hostname)) return [];
    if (/\/login\.html$/i.test(u.pathname)) u = new URL(u.searchParams.get('from') || '');
    if (!u.searchParams.get('goods_id')) return [];
    // share_img is Temu's "Shop on Temu" promo card (photo + price banner): only when there's no product photo.
    const ok = (x: string | null): x is string => !!x && /^https:\/\//.test(x);
    const t = u.searchParams.get('thumb_url'), s = u.searchParams.get('share_img');
    return ok(t) ? [t] : ok(s) ? [s] : [];
  } catch { return []; }
}
/** Stores whose share links open an "Open in our app" page with no price (price only inside their app). */
export function appOnlyStore(url?: string | null): string | null {
  let h = ''; try { h = new URL(String(url)).hostname.toLowerCase(); } catch { return null; }
  return /(^|\.)breadfast\.com$/.test(h) ? 'Breadfast' : null;
}
export const appOnlyNote = (store: string) => `${store} only shows prices in its app, so add the price below.`;
export const isTemu = (url: string) => { try { return /(^|\.)temu\.com$/i.test(new URL(url).hostname); } catch { return false; } };

export function pricesByLocation(url: string) {
  let h = ''; try { h = new URL(url).hostname.toLowerCase(); } catch { return false; }
  return /(^|\.)(shein|temu|aliexpress|hm|zara|bershka|pullandbear|stradivarius|massimodutti|oysho|mango|asos|nike|adidas|puma|farfetch|net-a-porter|mytheresa|ssense|uniqlo|cosstores|arket|stories|sephora|gap|newlook|boohoo|prettylittlething|shopbop|revolve|amazon|noon|namshi|6thstreet|ounass|levelshoes)\./.test(h + '.')
    || /^(onelink\.shein|share\.temu|amzn)\./.test(h);
}

/** A product name from shared text, e.g. "Check out Wool Coat on FARFETCH https://..." gives "Wool Coat". */
export function titleFromText(text: string, url: string) {
  let t = text.replace(url, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/(?:^|\s)(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S*/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  t = t.replace(/^(check (this |it )?out|look at this|i (just )?found this|found this|shop( now)?|i (like|love) this)\b[\s:!,.-]*/i, '')
    .replace(/^(on|at|from)\s+[\w &'.-]{1,30}:\s*/i, '')
    .replace(/^[A-Z][\w &'.]{1,24}\s*[-–:|]\s+/, '')
    .replace(/\s+(on|at|from|via)\s+[A-Z][\w &'.-]{1,30}\s*[!.]*$/i, '')
    .replace(/^["'“”‘’]+|["'“”‘’!.,:;\s]+$/g, '')
    .trim();
  return t.length >= 3 && t.length <= 120 ? t : '';
}
