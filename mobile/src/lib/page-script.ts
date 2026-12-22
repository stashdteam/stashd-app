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
  // Amazon (any country, also amzn.eu / amzn.to short links): its own layout, no product data for Google.
  // Reads only this product's price and photos, never the "related products" strips.
  function stashdAmazon(r) {
    if (!/amazon\\.|amzn\\./i.test(location.hostname)) return null;
    var $ = function (s, root) { return (root || document).querySelector(s); };
    var tx = function (e) { return e ? (e.textContent || '').replace(/\\s+/g, ' ').trim() : ''; };
    if (!$('#productTitle, #title, #dp, #ppd')) return null;
    var t = tx($('#productTitle')) || tx($('#title'));
    if (t) r.t = t;
    var by = tx($('#bylineInfo'));
    if (by) r.b = by.replace(/^[^:]{0,30}:\\s*/, '').replace(/^visit the\\s+/i, '').replace(/\\s+store$/i, '').trim();
    var money = function (el) {
      if (!el) return '';
      var o = tx($('.a-offscreen', el));
      if (/\\d/.test(o)) return o;
      var w = tx($('.a-price-whole', el)), f = tx($('.a-price-fraction', el)), s = tx($('.a-price-symbol', el));
      return w ? s + w.replace(/[.,]$/, '') + (f ? '.' + f : '') : '';
    };
    var roots = ['#corePrice_feature_div', '#corePriceDisplay_desktop_feature_div', '#corePrice_desktop', '#corePrice_mobile_feature_div',
      '#apex_desktop', '#apex_offerDisplay_mobile', '#apex_mobile_feature_div', '#price', '#buybox', '#qualifiedBuybox'];
    var now = '', was = '';
    for (var i = 0; i < roots.length && !now; i++) {
      var root = $(roots[i]); if (!root) continue;
      var ps = root.querySelectorAll('.a-price');
      for (var j = 0; j < ps.length && !now; j++) {
        var p = ps[j];
        if (/a-text-price/.test(p.className) || p.getAttribute('data-a-strike') || p.closest('.basisPrice, .pricePerUnit, [id*="unitPrice"]')) continue;
        now = money(p);
      }
      if (now) was = money($('.basisPrice .a-price, .a-price[data-a-strike]', root));
    }
    if (!now) {
      var olds = ['#priceblock_dealprice', '#priceblock_ourprice', '#priceblock_saleprice', '#price_inside_buybox', '#kindle-price', '#sns-base-price'];
      for (var k = 0; k < olds.length && !now; k++) { var e = tx($(olds[k])); if (/\\d/.test(e)) now = e; }
    }
    if (!now) {
      try {
        var d = JSON.parse($('#twister-plus-price-data-input').value);
        var g = [].concat(d.desktop_buybox_group_1 || d[Object.keys(d)[0]])[0];
        if (g && g.displayPrice) now = g.displayPrice;
      } catch (e2) {}
    }
    if (now) { r.p = ''; r.pt = now; r.wt = was; }
    else {
      var bp = $('#attach-base-product-price'), bc = $('#attach-currency-of-preference');
      if (bp && bp.value) { r.p = bp.value; if (bc && bc.value) r.c = bc.value; }
    }
    var av = tx($('#availability'));
    r.s = !!$('#outOfStock') || /currently unavailable|out of stock|غير متوفر|غير متاح/i.test(av);
    // Photos: the gallery data of this product (colorImages), else the main picture and its thumbnails.
    var ims = [], data = '';
    document.querySelectorAll('script:not([src])').forEach(function (s) {
      if (data) return;
      var c = s.textContent || '', at = c.indexOf('colorImages');
      if (at >= 0) data = c.slice(at, at + 80000);
    });
    var stop = data.search(/colorToAsin|heroImage|landingAsinColor/);
    if (stop > 0) data = data.slice(0, stop);
    var m, re = /"hiRes"\\s*:\\s*(null|"[^"]*")[^{}]*?"large"\\s*:\\s*"(https:[^"]+)"/g;   // one photo per gallery entry: hiRes, else large
    while ((m = re.exec(data))) ims.push(m[1] !== 'null' ? JSON.parse(m[1]) : m[2]);
    if (!ims.length) {
      var main = $('#landingImage, #imgTagWrapperId img, #main-image, #imgBlkFront, img[data-a-hires], img[data-old-hires]');
      if (main) {
        var hi = main.getAttribute('data-old-hires') || main.getAttribute('data-a-hires'), dyn = main.getAttribute('data-a-dynamic-image');
        if (hi) ims.push(hi);
        else if (dyn) { try { ims.push(Object.keys(JSON.parse(dyn))[0]); } catch (e3) {} }
        if (main.currentSrc || main.src) ims.push(main.currentSrc || main.src);
      }
      document.querySelectorAll('#altImages img, #imageBlock img, #image-block img, #main-image-container img, #imageBlock_feature_div img').forEach(function (x) {
        var src = x.getAttribute('data-a-hires') || x.getAttribute('data-old-hires') || x.currentSrc || x.src;
        if (src) ims.push(src);
      });
    }
    var seen = {}, out = [];
    ims.forEach(function (u) {
      if (!/\\/images\\/I\\//.test(u) || /play-icon|video|sprite|pixel/i.test(u)) return;
      u = u.replace(/\\._[^/]*_\\.(jpe?g|png|webp|gif)$/i, '.$1');        // full size: drop ._AC_SX38_ etc.
      var id = (u.match(/\\/I\\/([^./]+)/) || [])[1];
      if (!id || seen[id]) return; seen[id] = 1; out.push(u);
    });
    if (out.length) r.i = out[0];
    return out.slice(0, 10);
  }
  var SKIP = '[class*="related" i], [class*="recommend" i], [class*="sponsor" i], [class*="similar" i], [class*="upsell" i], [class*="recently" i], [id*="related" i], [id*="recommend" i], [id*="sims" i], aside, footer';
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
    var az = stashdAmazon(r);
    if (az) imgs = az;
    if (!r.p && !r.pt) {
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
    if (!az) document.querySelectorAll('meta[property="og:image"]').forEach(function (m) { imgs.push(m.getAttribute('content')); });
    if (!az && imgs.length < 3) document.querySelectorAll('main img, [class*="product" i] img, [class*="gallery" i] img').forEach(function (el) {
      if (el.closest(SKIP)) return;   // other products: related, recommended, sponsored, recently viewed
      if ((el.naturalWidth || el.width) >= 300) imgs.push(el.currentSrc || el.src);
    });
    var seen = {};
    r.im = imgs.filter(function (u) {
      if (!u || /^data:|\\.svg(\\?|$)|logo|icon|sprite/i.test(u)) return false;
      try { u = new URL(u, location.href).href; } catch (e) { return false; }
      var k = u.replace(/[?#].*$/, '').replace(/_(\\d+x\\d*|\\d*x\\d+)(?=\\.\\w+$)/, '');
      if (seen[k]) return false; seen[k] = 1; return true;
    }).map(function (u) { return new URL(u, location.href).href; }).slice(0, 10);
    if (!az && r.s == null) r.s = /\\b(sold out|out of stock|agotado|nicht verfügbar)\\b/i.test(txt(document.querySelector('[class*="stock" i], [class*="availability" i], button[disabled][class*="add" i]')));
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
