/**
 * Runs inside the store page in a hidden browser on the phone (same idea as the website's
 * Safari Shortcut script, shortcut.js). Stores that block servers (Zara, Selfridges and other
 * bot-protected sites) usually load normally here. Waits for the page to fill in, then posts
 * { t, b, i, p, c, s, pt, wt, im } back to the app.
 */
export const PAGE_SCRIPT = `(function () {
  if (window.__stashd) return; window.__stashd = 1;
  function q(s) { var e = document.querySelector(s); return e ? (e.getAttribute('content') || '').trim() : ''; }
  function txt(e) { return e ? (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40) : ''; }
  function read() {
    var imgs = [];
    var r = {
      u: location.href,
      t: q('meta[property="og:title"]') || document.title,
      b: q('meta[property="og:site_name"]'),
      i: q('meta[property="og:image"]'),
      p: q('meta[property="product:price:amount"]') || q('meta[property="og:price:amount"]') || q('[itemprop=price][content]'),
      c: q('meta[property="product:price:currency"]') || q('meta[property="og:price:currency"]') || q('[itemprop=priceCurrency][content]')
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
      try {
        [].concat(JSON.parse(s.textContent)).forEach(function f(n) {
          if (!n || typeof n !== 'object') return;
          if (n['@graph']) [].concat(n['@graph']).forEach(f);
          if (n.hasVariant) [].concat(n.hasVariant).slice(0, 1).forEach(f);
          if (!/Product/.test([].concat(n['@type']).join(' '))) return;
          var o = [].concat(n.offers || [])[0] || {};
          if (o.offers) o = [].concat(o.offers)[0] || o;
          r.t = n.name || r.t;
          r.b = (n.brand && (n.brand.name || (typeof n.brand === 'string' ? n.brand : ''))) || r.b;
          var ims = [].concat(n.image || []).map(function (x) { return x && (x.url || x.contentUrl || x); }).filter(function (x) { return typeof x === 'string'; });
          r.i = ims[0] || r.i; imgs = imgs.concat(ims);
          r.p = o.price || o.lowPrice || (o.priceSpecification && o.priceSpecification.price) || r.p;
          r.c = o.priceCurrency || (o.priceSpecification && o.priceSpecification.priceCurrency) || r.c;
          if (o.availability) r.s = /OutOfStock|SoldOut/i.test(o.availability);
        });
      } catch (e) {}
    });
    if (!r.p) {
      var pick = function (sels, wantOld) {
        for (var i = 0; i < sels.length; i++) {
          var els = document.querySelectorAll(sels[i]);
          for (var j = 0; j < els.length; j++) {
            var el = els[j], t = txt(el);
            if (!/\\d/.test(t) || t.length > 24) continue;
            if (!wantOld && el.closest('del, s, [class*="old" i], [class*="compare" i], [class*="crossed" i], [class*="original" i]')) continue;
            return t;
          }
        }
        return '';
      };
      r.pt = pick(['[itemprop=price]', '[data-testid*="price" i]', '[class*="money-amount__main" i]', '[class*="price-current" i]', '[class*="current-price" i]', '[class*="sale-price" i]', '[class*="price__current" i]', '[class*="product-price" i] span', '[class*="price" i] span', '[class*="price" i]'], false);
      r.wt = pick(['[class*="price" i] del', '[class*="price" i] s', 'del', 's', '[class*="old-price" i]', '[class*="price-old" i]', '[class*="compare" i]', '[class*="crossed" i]', '[class*="original-price" i]'], true);
    }
    if (!r.p && !r.pt) {
      var all = ''; document.querySelectorAll('script:not([src])').forEach(function (s) { if (all.length < 3e6) all += s.textContent; });
      var sale = all.match(/"(?:salePrice|currentPrice|finalPrice)"\\s*:\\s*"?([£$€]?\\s?\\d[\\d.,]*)/i);
      var list = all.match(/"(?:listPrice|regularPrice|originalPrice)"\\s*:\\s*"?([£$€]?\\s?\\d[\\d.,]*)/i) || all.match(/"price"\\s*:\\s*"([£$€]\\s?\\d[\\d.,]*)"/i);
      if (sale || list) { r.pt = (sale || list)[1]; if (sale && list) r.wt = list[1]; }
    }
    document.querySelectorAll('meta[property="og:image"]').forEach(function (m) { imgs.push(m.getAttribute('content')); });
    if (imgs.length < 3) document.querySelectorAll('main img, [class*="product" i] img, [class*="gallery" i] img').forEach(function (el) {
      if ((el.naturalWidth || el.width) >= 300) imgs.push(el.currentSrc || el.src);
    });
    var seen = {};
    r.im = imgs.filter(function (u) {
      if (!u || /^data:|\\.svg(\\?|$)|logo|icon|sprite/i.test(u)) return false;
      try { u = new URL(u, location.href).href; } catch (e) { return false; }
      var k = u.replace(/[?#].*$/, '').replace(/_(\\d+x\\d*|\\d*x\\d+)(?=\\.\\w+$)/, '');
      if (seen[k]) return false; seen[k] = 1; return true;
    }).map(function (u) { return new URL(u, location.href).href; }).slice(0, 10);
    if (r.s == null) r.s = /\\b(sold out|out of stock|agotado|nicht verfügbar)\\b/i.test(txt(document.querySelector('[class*="stock" i], [class*="availability" i], button[disabled][class*="add" i]')));
    return r;
  }
  var tries = 0;
  function tick() {
    tries++;
    var r = read();
    // Send as soon as a price shows (no need to wait for every photo and tracker to load).
    // Pages that fill in later get up to ~10 s.
    if ((r.p || r.pt) || tries >= 20) window.ReactNativeWebView.postMessage(JSON.stringify(r));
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
