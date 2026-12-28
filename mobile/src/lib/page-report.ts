/** MADE BY scripts/build-shortcut.mjs (from page-core.ts): edit those, not this file. */
export const REPORT_SCRIPT = String.raw`(function () {
  if (window.__stashdReport) return; window.__stashdReport = 1;
  function run() {


var SKIP = '[class*="related" i], [class*="recommend" i], [class*="sponsor" i], [class*="similar" i], [class*="upsell" i], [class*="recently" i], [class*="cross-sell" i], [class*="you-may" i], [id*="related" i], [id*="recommend" i], [id*="sims" i], aside, footer, nav';
/* Store back offices: their photo addresses don't open for shoppers (a blank first photo), e.g. Sephora's */
/* bkwk-prd.my.commercecloud.salesforce.com. */
var BAD_HOST = /^https?:\/\/[^/]*(commercecloud\.salesforce\.com|\.demandware\.net|sandbox|staging|localhost)[/:]/i;
var BAD_IMG = /^data:|\.svg(\?|$)|logo|icon|sprite|blank\.|placeholder|spacer|transparent|loading|lazy-?load|1x1|pixel|badge|flag/i;
function stashdQ(s) { var e = document.querySelector(s); return e ? (e.getAttribute('content') || '').trim() : ''; }
function stashdTxt(e) { return e ? (e.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
function stashdAbs(u) {
  if (!u || typeof u !== 'string') return '';
  try { var x = new URL(u.trim(), location.href); if (!/^https?:$/.test(x.protocol)) return ''; x.protocol = 'https:'; return x.href; } catch (e) { return ''; }
}
/* "1.299,00 \u20ac" \u2192 1299, "AED 1,299.00" \u2192 1299 */
function stashdNum(s) {
  var n = (String(s == null ? '' : s).match(/\d[\d.,\s]*/) || [''])[0].replace(/\s/g, '');
  var d = n.lastIndexOf('.'), c = n.lastIndexOf(',');
  if (d >= 0 && c >= 0) n = c > d ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  else if (c >= 0) n = /,\d{3}$/.test(n) ? n.replace(/,/g, '') : n.replace(',', '.');
  var v = parseFloat(n); return isFinite(v) && v > 0 ? v : null;
}
/* A {...} block starting at src[i], strings and nesting respected. */
function stashdBlock(src, i) {
  if (i < 0) return '';
  var d = 0, q = '', esc = false;
  for (var k = i; k < src.length && k < i + 400000; k++) {
    var ch = src.charAt(k);
    if (q) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === q) q = ''; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === '{') d++;
    else if (ch === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  return '';
}
/* The best picture an <img> can give: zoom / lazy-load attributes, the biggest srcset entry, then src. */
function stashdImgSrc(el) {
  var ss = el.getAttribute('data-srcset') || el.getAttribute('srcset') || '', best = '', bw = 0;
  /* srcset = "url 1x, url 2x" \u2014 addresses may contain commas themselves (qlt=80,1), so walk the words. */
  var parts = ss.trim() ? ss.trim().split(/\s+/) : [], k = 0;
  while (k < parts.length) {
    var url = parts[k], w = 1;
    if (!/,$/.test(url) && parts[k + 1] && /^[\d.]+[wx],?$/.test(parts[k + 1])) { w = parseFloat(parts[k + 1]); k += 2; } else k += 1;
    url = url.replace(/,$/, '');
    if (url && w >= bw) { bw = w; best = url; }
  }
  return el.getAttribute('data-zoom-image') || el.getAttribute('data-zoom') || el.getAttribute('data-large') || el.getAttribute('data-full') ||
    best || el.getAttribute('data-src') || el.getAttribute('data-lazy') || el.getAttribute('data-original') || el.currentSrc || el.src || '';
}
/* Crossed out? Checked on the price and its 3 nearest wrappers only, by tag, by class name and by CSS. */
/* A class name that also says new/now/current (noon's "oldAndNewPrices" box holds both prices) doesn't count. */
var STRUCK_CLASS = /old|was|regular|compare|original|before|strike|crossed|has--special|list-?price/i;
function stashdStruck(el) {
  for (var a = el, n = 0; a && a.nodeType === 1 && n < 4; a = a.parentElement, n++) {
    if (/^(DEL|S|STRIKE)$/.test(a.tagName)) return true;
    var toks = String(a.getAttribute('class') || '').split(/\s+/);
    for (var k = 0; k < toks.length; k++) if (STRUCK_CLASS.test(toks[k]) && !/new|now|current|final/i.test(toks[k])) return true;
    var cs = getComputedStyle(a);
    if (/line-through/.test(cs.textDecorationLine || cs.textDecoration || '')) return true;
  }
  return false;
}
/* An ad: the price itself ends in "Ad", or its card has an "Ad" / "Sponsored" badge (noon's ads are plain cards, not links). */
function stashdIsAd(el, t) {
  if (/(^|[\d\s.])(ad|sponsored|\u0625\u0639\u0644\u0627\u0646|\u0645\u0645\u0648\u0644)$/i.test(t)) return true;
  for (var a = el.parentElement, n = 0; a && n < 4; a = a.parentElement, n++) {
    var kids = a.querySelectorAll('*');
    if (kids.length > 80) break;
    for (var k = 0; k < kids.length; k++) if (/^(ad|ads|sponsored|promoted|\u0625\u0639\u0644\u0627\u0646|\u0645\u0645\u0648\u0644)$/i.test(stashdTxt(kids[k]))) return true;
  }
  return false;
}
/* Inside a link to a different product page? (ads, "market" tiles, related cards: noon showed an ad's price.) */
function stashdOtherProduct(el) {
  var a = el.closest('a[href]'); if (!a) return false;
  try {
    var u = new URL(a.getAttribute('href'), location.href);
    if (/^(javascript|mailto|tel):/i.test(u.protocol) || u.href.indexOf('#') === location.href.length) return false;
    return u.pathname.replace(/\/+$/, '') !== location.pathname.replace(/\/+$/, '');
  } catch (e) { return false; }
}
/* The prices shown on screen next to the product: { now, was } (was = crossed out). */
function stashdVisiblePrice() {
  var h1 = document.querySelector('h1');
  var els = document.querySelectorAll('[class*="price" i], [data-testid*="price" i], [itemprop=price], del, s, ins');
  var now = '', was = '', nowEl = null, struck = [];
  var num = function (t) { var m = String(t).replace(/[\s\u00a0]/g, '').match(/\d[\d.,]*/); if (!m) return NaN; var n = m[0]; n = /,\d{1,2}$/.test(n) ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, ''); return parseFloat(n); };
  for (var i = 0; i < els.length && i < 600; i++) {
    var el = els[i], t = stashdTxt(el);
    if (!/\d/.test(t) || t.length > 24 || /%|\boff\b|save/i.test(t)) continue;
    if ((t.match(/\d[\d.,]*/g) || []).length > 1) continue;          /* a wrapper holding two prices */
    if (el.closest(SKIP) || !el.getClientRects().length || stashdOtherProduct(el) || stashdIsAd(el, t)) continue;    /* other products (ads too), hidden copies */
    if (h1 && (h1.compareDocumentPosition(el) & 2) && !el.closest('main, [class*="product" i]')) continue; /* banners above the product */
    if (stashdStruck(el)) struck.push(t); else if (!now) { now = t; nowEl = el; }
  }
  /* The old price is a crossed-out number ABOVE the price shown (H&M also crosses out a hidden copy of the sale price). */
  var nn = num(now);
  for (var q = 0; q < struck.length && !was; q++) { var sn = num(struck[q]); if (!now || (sn > nn * 1.005 && sn < nn * 5)) was = struck[q]; }
  /* No crossed-out price among the price labels: look around the price shown (any crossed-out number nearby). */
  for (var a = nowEl && nowEl.parentElement, up = 0; a && !was && up < 4; a = a.parentElement, up++) {
    var near = a.querySelectorAll('*');
    for (var k = 0; k < near.length && k < 60 && !was; k++) {
      var x = near[k], xt = stashdTxt(x);
      if (x === nowEl || stashdOtherProduct(x) || stashdIsAd(x, xt) || x.children.length > 2 || !/\d/.test(xt) || xt.length > 24 || /%/.test(xt) || (xt.match(/\d[\d.,]*/g) || []).length > 1) continue;
      if (stashdStruck(x) && x.getClientRects().length && num(xt) > nn * 1.005 && num(xt) < nn * 5) was = xt;
    }
  }
  return { now: now, was: was };
}

/* Amazon (any country, also amzn.eu / amzn.to links): its own layout, no product data for Google. */
function stashdAmazon(r) {
  if (!/amazon\.|amzn\./i.test(location.hostname)) return null;
  var $ = function (s, root) { return (root || document).querySelector(s); };
  if (!$('#productTitle, #title, #dp, #ppd')) return null;
  var t = stashdTxt($('#productTitle')) || stashdTxt($('#title'));
  if (t) r.t = t;
  var by = stashdTxt($('#bylineInfo'));
  if (by) r.b = by.replace(/^[^:]{0,30}:\s*/, '').replace(/^visit the\s+/i, '').replace(/\s+store$/i, '').trim();
  var money = function (el) {
    if (!el) return '';
    var o = stashdTxt($('.a-offscreen', el));
    if (/\d/.test(o)) return o;
    var w = stashdTxt($('.a-price-whole', el)), f = stashdTxt($('.a-price-fraction', el)), s = stashdTxt($('.a-price-symbol', el));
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
    for (var k = 0; k < olds.length && !now; k++) { var e = stashdTxt($(olds[k])); if (/\d/.test(e)) now = e; }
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
  r.s = !!$('#outOfStock') || /currently unavailable|out of stock|\u063a\u064a\u0631 \u0645\u062a\u0648\u0641\u0631|\u063a\u064a\u0631 \u0645\u062a\u0627\u062d/i.test(stashdTxt($('#availability')));
  /* Photos: this product's gallery (colorImages). Phone pages list every colour as JSON ("large" first); */
  /* computer pages use 'initial' with single quotes ("hiRes" first). One photo per entry: hiRes, else large. */
  var ims = [], data = '', src = '';
  document.querySelectorAll('script:not([src])').forEach(function (s) {
    if (data) return;
    var c = s.textContent || '', at = c.search(/["']colorImages["']\s*:\s*\{/);
    if (at >= 0) { src = c; data = stashdBlock(c, c.indexOf('{', at)); }
  });
  var color = (src.match(/["']landingAsinColor["']\s*:\s*["']([^"']*)["']/) || [])[1];
  var list = null;
  try { var all = JSON.parse(data); list = all.initial || (color && all[color]) || all[Object.keys(all)[0]]; } catch (e3) {}
  if (list && list.forEach) list.forEach(function (x) { if (x && (x.hiRes || x.large)) ims.push(x.hiRes || x.large); });
  else {
    var m, re = /"(large|hiRes)"\s*:\s*(null|"[^"]*")/g, cur = {};
    while ((m = re.exec(data))) {
      cur[m[1]] = m[2] === 'null' ? '' : JSON.parse(m[2]);
      if ('large' in cur && 'hiRes' in cur) { ims.push(cur.hiRes || cur.large); cur = {}; }
    }
  }
  if (!ims.length) {
    var main = $('#landingImage, #imgTagWrapperId img, #main-image, #imgBlkFront, img[data-a-hires], img[data-old-hires]');
    if (main) {
      var hi = main.getAttribute('data-old-hires') || main.getAttribute('data-a-hires'), dyn = main.getAttribute('data-a-dynamic-image');
      if (hi) ims.push(hi);
      else if (dyn) { try { ims.push(Object.keys(JSON.parse(dyn))[0]); } catch (e4) {} }
      if (main.currentSrc || main.src) ims.push(main.currentSrc || main.src);
    }
    document.querySelectorAll('#altImages img, #imageBlock img, #image-block img, #main-image-container img, #imageBlock_feature_div img').forEach(function (x) {
      var s2 = x.getAttribute('data-a-hires') || x.getAttribute('data-old-hires') || x.currentSrc || x.src;
      if (s2) ims.push(s2);
    });
  }
  var seen = {}, out = [];
  ims.forEach(function (u) {
    if (!/\/images\/I\//.test(u) || /play-icon|video|sprite|pixel/i.test(u)) return;
    u = u.replace(/\._[^/]*_\.(jpe?g|png|webp|gif)$/i, '.$1');        /* full size: drop ._AC_SX38_ etc. */
    var id = (u.match(/\/I\/([^./]+)/) || [])[1];
    if (!id || seen[id]) return; seen[id] = 1; out.push(u);
  });
  if (out.length) r.i = out[0];
  return out.slice(0, 10);
}

/* Temu shows products on the web only after signing in: shared links land on login.html?from=<product page>. */
/* That address still carries the product's photos (thumb_url, share_img), so keep those; the price needs typing. */
function stashdTemuLogin() {
  if (!/(^|\.)temu\.com$/i.test(location.hostname) || !/\/login\.html$/i.test(location.pathname)) return null;
  try {
    var from = new URL(new URL(location.href).searchParams.get('from') || '');
    if (!from.searchParams.get('goods_id')) return null;
    var t = from.searchParams.get('thumb_url'), sh = from.searchParams.get('share_img'), ok = function (u) { return /^https:\/\//.test(u || ''); };
    var im = ok(t) ? [t] : ok(sh) ? [sh] : []; /* share_img = Temu's promo card, only as a last resort */
    return { u: from.href, t: '', b: 'Temu', i: im[0] || '', p: '', c: '', s: false, vis: true, im: im, login: 'temu' };
  } catch (e) { return null; }
}
function stashdRead() {
  var temu = stashdTemuLogin(); if (temu) return temu;
  var imgs = [];
  var r = {
    u: location.href,
    t: stashdQ('meta[property="og:title"]') || document.title,
    b: stashdQ('meta[property="og:site_name"]'),
    i: stashdQ('meta[property="og:image"]') || stashdQ('meta[property="og:image:secure_url"]') || stashdQ('meta[name="twitter:image"]'),
    p: stashdQ('meta[property="product:price:amount"]') || stashdQ('meta[property="og:price:amount"]') || stashdQ('[itemprop=price][content]'),
    c: stashdQ('meta[property="product:price:currency"]') || stashdQ('meta[property="og:price:currency"]') || stashdQ('[itemprop=priceCurrency][content]'),
    vis: false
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
  if (az) { imgs = az; r.vis = !!r.pt; }
  else {
    /* What the shopper actually sees wins over the page's data for Google, which often keeps the */
    /* regular price during a sale (e.g. H&M Middle East: AED 80, was 139). */
    var vp = stashdVisiblePrice(), n = stashdNum(vp.now), w = stashdNum(vp.was), sp = stashdNum(r.p);
    if (n) {
      r.vis = true;
      var sale = w && n < w;
      if (!sp || (sale && (Math.abs(sp - w) / w < 0.02 || Math.abs(sp - n) / n < 0.02))) { r.p = ''; r.pt = vp.now; r.wt = sale ? vp.was : ''; }
      /* The page's data keeps a higher (regular) price than the one on screen: that's a sale. */
      else if (!sale && sp > n * 1.02 && sp < n * 5) { r.wt = r.p; r.p = ''; r.pt = vp.now; }
    }
  }
  if (!r.p && !r.pt) {
    /* Price data the page keeps for its own app (e.g. Sephora: "listPrice":"$22.00") */
    var all = ''; document.querySelectorAll('script:not([src])').forEach(function (s) { if (all.length < 3e6) all += s.textContent; });
    var sl = all.match(/"(?:salePrice|specialPrice|currentPrice|finalPrice)"\s*:\s*"?([\u00a3$\u20ac]?\s?\d[\d.,]*)/i);
    var ls = all.match(/"(?:listPrice|regularPrice|originalPrice)"\s*:\s*"?([\u00a3$\u20ac]?\s?\d[\d.,]*)/i) || all.match(/"price"\s*:\s*"([\u00a3$\u20ac]\s?\d[\d.,]*)"/i);
    if (sl || ls) { r.pt = (sl || ls)[1]; if (sl && ls) r.wt = ls[1]; }
  }
  /* Photos: structured data + every og:image, then the product's own gallery on the page. */
  if (!az) document.querySelectorAll('meta[property="og:image"]').forEach(function (m) { imgs.push(m.getAttribute('content')); });
  var distinct = {};
  imgs.forEach(function (u) { if (u && !BAD_IMG.test(u)) distinct[stashdAbs(u).replace(/[?#].*$/, '')] = 1; });
  if (!az && Object.keys(distinct).length < 3) {   /* the same photo listed per size counts once */
    var gal = [];
    document.querySelectorAll('main img, [class*="product" i] img, [class*="gallery" i] img, [class*="slider" i] img, [class*="swiper" i] img, [class*="carousel" i] img, [class*="zoom" i] img, [class*="media" i] img, picture img').forEach(function (el) {
      if (el.closest(SKIP)) return;   /* other products: related, recommended, sponsored, recently viewed */
      var box = el.getBoundingClientRect();
      var big = el.naturalWidth >= 300 || box.width >= 200 || (!el.complete || !el.naturalWidth ? box.width >= 120 || el.hasAttribute('data-src') || el.hasAttribute('data-srcset') : false);
      if (big) gal.push(stashdImgSrc(el));
    });
    /* <picture> galleries often keep the real photo only in <source srcset> (the <img> is a blank placeholder). */
    document.querySelectorAll('picture source[srcset], picture source[data-srcset]').forEach(function (el) {
      if (!el.closest(SKIP)) gal.push(stashdImgSrc(el));
    });
    /* Keep the photos that carry the same product code as the main photo or the page address */
    /* (e.g. R04705314, 13450471; Sephora: P1000215657_2.jpg). */
    var codes = (stashdAbs(r.i || imgs[0] || '').replace(/^https?:\/\/[^/]+/, '') + ' ' + location.pathname).match(/\d{6,}/g) || [];
    var same = gal.filter(function (u) { return codes.some(function (c) { return u.indexOf(c) >= 0; }); });
    imgs = imgs.concat(same.length ? same : gal);
  }
  var seen = {}, promo = '';
  try { if (/(^|\.)temu\.com$/i.test(location.hostname)) promo = new URL(location.href).searchParams.get('share_img') || ''; } catch (e) {}
  r.im = imgs.map(stashdAbs).filter(function (u) {
    if (!u || BAD_IMG.test(u) || BAD_HOST.test(u)) return false;
    if (promo && u.replace(/[?#].*$/, '') === promo.replace(/[?#].*$/, '')) return false;   /* Temu's "Shop on Temu" promo card */
    /* The same photo on two addresses (store's image server and its back office) counts once: compare the file. */
    var k = u.replace(/[?#].*$/, '').replace(/_(\d+x\d*|\d*x\d+)(?=\.\w+$)/, '').split('/').slice(-2).join('/');
    if (seen[k]) return false; seen[k] = 1; return true;
  }).slice(0, 10);
  /* The cover must be a real, full web address (some stores give "/images/\u2026" or "//cdn\u2026"). */
  r.i = stashdAbs(r.i);
  if (!r.i || BAD_IMG.test(r.i) || BAD_HOST.test(r.i)) r.i = r.im[0] || '';
  if (!az && r.s == null) r.s = /\b(sold out|out of stock|agotado|nicht verf\u00fcgbar|\u063a\u064a\u0631 \u0645\u062a\u0648\u0641\u0631|\u0646\u0641\u0630\u062a \u0627\u0644\u0643\u0645\u064a\u0629)\b/i.test(stashdTxt(document.querySelector('[class*="stock" i], [class*="availability" i], button[disabled][class*="add" i]')));
  return r;
}

var cut = function (x, n) { x = x == null ? '' : String(x).replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '\u2026' : x; };
var cls = function (el) { var out = [], a = el; for (var i = 0; a && i < 3; i++, a = a.parentElement) out.push(a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (a.className && a.className.baseVal == null ? '.' + String(a.className).trim().split(/\s+/).slice(0, 3).join('.') : '')); return out.join(' < '); };
var rep = { v: 1, url: location.href, title: document.title, lang: navigator.language, tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone, ua: navigator.userAgent.slice(0, 120) };
try { var rr = stashdRead(); rr.im = (rr.im || []).slice(0, 4); rep.read = rr; } catch (e) { rep.readError = String(e); }
rep.meta = []; document.querySelectorAll('meta[property^="og:"], meta[property^="product:"], meta[name^="twitter:image"], [itemprop=price], [itemprop=priceCurrency]').forEach(function (m) { rep.meta.push((m.getAttribute('property') || m.getAttribute('name') || m.getAttribute('itemprop')) + '=' + cut(m.getAttribute('content') || m.textContent, 90)); });
rep.ld = []; document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) { rep.ld.push(cut(s.textContent, 500)); });
rep.prices = []; document.querySelectorAll('body *').forEach(function (el) {
  if (rep.prices.length >= 14 || el.children.length > 2 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) return;
  var t = stashdTxt(el); if (t.length > 30 || !/\d/.test(t) || !/[\u00a3$\u20ac\u00a5\u20b9]|AED|EGP|SAR|KWD|QAR|USD|EUR|GBP|LE|\u062c\.\u0645|\u062f\.\u0625|price/i.test(t + ' ' + el.className)) return;
  if (!el.getClientRects().length) return;
  rep.prices.push({ t: t, at: cls(el), struck: stashdStruck(el), skip: !!el.closest(SKIP) });
});
rep.imgs = []; document.querySelectorAll('img, picture source, [style*="background-image"]').forEach(function (el) {
  if (rep.imgs.length >= 14) return;
  var b = el.getBoundingClientRect(), src = el.tagName === 'SOURCE' ? stashdImgSrc(el) : el.tagName === 'IMG' ? stashdImgSrc(el) : ((el.getAttribute('style') || '').match(/url\(["']?([^"')]+)/) || [])[1];
  if (!src || BAD_IMG.test(src) || (el.tagName !== 'SOURCE' && b.width < 100)) return;
  rep.imgs.push({ src: cut(src, 140), at: cls(el), w: Math.round(b.width), nw: el.naturalWidth || 0, skip: !!el.closest(SKIP) });
});
var all = ''; document.querySelectorAll('script:not([src])').forEach(function (s) { if (all.length < 4e6) all += s.textContent + '\n'; });
rep.globals = (all.match(/(window\.[A-Za-z_$][\w$]*|__NEXT_DATA__|__NUXT__|drupalSettings|rawData|__INITIAL_STATE__|__PRELOADED_STATE__)\s*=/g) || []).slice(0, 12);
rep.dataPrices = (all.match(/"[A-Za-z_]*[Pp]rice[A-Za-z_]*"\s*:\s*("[^"]{0,24}"|[\d.]+|\{[^{}]{0,80})/g) || []).slice(0, 16);
rep.dataImgs = (all.match(/https?:\\?\/\\?\/[^"'\s]{5,120}\.(?:jpe?g|png|webp)[^"'\s]{0,40}/gi) || []).slice(0, 8);
var out = JSON.stringify(rep);
/* Too long: shorten the lists (never cut the text, so the report stays readable). */
['ld', 'dataImgs', 'imgs', 'meta', 'dataPrices', 'prices'].forEach(function (k) { if (out.length > 12000 && rep[k]) { rep[k] = rep[k].slice(0, 4).map(function (x) { return typeof x === 'string' ? cut(x, 160) : x; }); out = JSON.stringify(rep); } });
/* Plain letters and numbers only (base64), so the clipboard and chat apps can't turn it into a link or cut it. */
window.ReactNativeWebView.postMessage('STASHDCHECK' + btoa(unescape(encodeURIComponent(out))));

  }
  function later() { setTimeout(function () { try { run(); } catch (e) { window.ReactNativeWebView.postMessage('STASHDCHECK-ERROR ' + e); } }, 6000); }
  if (document.readyState !== 'loading') later(); else document.addEventListener('DOMContentLoaded', later);
})(); true;`;
