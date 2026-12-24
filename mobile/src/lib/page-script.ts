/**
 * Runs inside the store page in a hidden browser on the phone (same idea as the website's
 * Safari Shortcut script, shortcut.js). Stores that block servers (Zara, Selfridges and other
 * bot-protected sites) usually load normally here. Waits for the page to fill in, then posts
 * { t, b, i, p, c, s, pt, wt, im } back to the app.
 */
import { PAGE_CORE } from './page-core';

export const PAGE_SCRIPT = `(function () {
  if (window.__stashd) return; window.__stashd = 1;
${PAGE_CORE}
  var tries = 0, last = '', same = 0;
  function tick() {
    tries++;
    var r = stashdRead();
    // The price shown on screen is sent once it has stayed the same for 1 s (at least ~2 s after the page opens): stores like
    // H&M first show the regular price and the gallery's first photo, then switch to the sale price and load
    // the other photos. A price only from the page's data waits ~3 s for the screen price; anything else gets
    // up to ~18 s (Temu and Shein fill in slowly).
    var sig = [r.p, r.pt, r.wt, r.c, (r.im || []).length].join('|');
    same = sig === last ? same + 1 : 0; last = sig;
    // Stores that price by location (H&M, Zara, Shein…) often swap in the sale price late: wait longer there.
    var slow = !!window.__stashdSlow, steady = same >= (slow ? 3 : 2);
    if ((r.vis && steady && tries >= (slow ? 8 : 5)) || (r.vis && tries >= 16) || (r.p && !r.vis && tries >= 6) || ((r.p || r.pt) && tries >= 12) || tries >= 36) window.ReactNativeWebView.postMessage(JSON.stringify(r));
    else setTimeout(tick, 500);
  }
  if (document.readyState !== 'loading') setTimeout(tick, 150);
  else document.addEventListener('DOMContentLoaded', function () { setTimeout(tick, 150); });
})(); true;`;

const SYMBOLS: [RegExp, string][] = [
  [/E£|LE\b|EGP|ج\.?م/i, 'EGP'], [/AED|د\.إ/i, 'AED'], [/SAR|ر\.س/i, 'SAR'], [/KWD|د\.ك/i, 'KWD'], [/QAR|ر\.ق/i, 'QAR'],
  [/£|GBP/i, 'GBP'], [/€|EUR/i, 'EUR'], [/US\$|USD|\$/i, 'USD'],
];

/** "£1,234.50" → { amount: 1234.5, currency: 'GBP' }; "1.234,50 €" → 1234.5 EUR. */
export function parsePriceText(text?: string | number | null) {
  if (text == null || text === '') return { amount: null as number | null, currency: '' };
  const s = String(text);
  const currency = SYMBOLS.find(([re]) => re.test(s))?.[1] || '';
  let n = (s.match(/\d[\d.,\s]*/)?.[0] || '').replace(/\s/g, '');
  const lastDot = n.lastIndexOf('.'), lastComma = n.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    n = lastComma > lastDot ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  } else if (lastComma >= 0) {
    n = /,\d{3}$/.test(n) ? n.replace(/,/g, '') : n.replace(',', '.');
  } else if ((n.match(/\./g) || []).length > 1 || (/^\d{1,3}\.\d{3}$/.test(n) && !['KWD', 'BHD', 'OMR'].includes(currency))) {
    n = n.replace(/\./g, '');
  }
  const amount = n ? Number(n) : NaN;
  return { amount: Number.isFinite(amount) ? amount : null, currency };
}
