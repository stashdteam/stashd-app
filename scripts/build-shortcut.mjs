// Makes shortcut.js (the iPhone Safari Shortcut script) from the shared page reader in
// mobile/src/lib/page-core.ts, so the Shortcut and the phone app always read pages the same way.
// Run: node scripts/build-shortcut.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../mobile/src/lib/page-core.ts', import.meta.url), 'utf8');
const raw = src.slice(src.indexOf('String.raw`') + 11, src.lastIndexOf('`'));
// Paste-proof for the Shortcuts app: no "// " line comments (if lines get joined, one would swallow the
// rest of the script: "Unexpected end of script") and plain ASCII only (non-English letters become \u escapes).
const safe = (js) => js.split('\n').map((line) => {
  const m = line.match(/^(\s*)\/\/ ?(.*)$/) || line.match(/^(.*?[;{}),])(\s+)\/\/ (.*)$/);
  if (!m) return line;
  if (m.length === 3) return m[1] + '/* ' + m[2].replace(/\*\//g, '* /') + ' */';
  return m[1] + m[2] + '/* ' + m[3].replace(/\*\//g, '* /') + ' */';
}).join('\n').replace(/[^\x00-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const core = safe(raw);
const out = `/* Stashd: "Run JavaScript on Web Page" script for the iPhone Shortcut.
   Runs inside the store page in your own Safari and returns a Stashd link with the product details.
   The Shortcut's next action, "Open URLs", opens that link.
   MADE BY scripts/build-shortcut.mjs from mobile/src/lib/page-core.ts: edit that file, not this one. */
var STASHD = 'https://stashdteam.github.io/stashd-app/';
${core}
var r = stashdRead();
delete r.vis;
completion(STASHD + '?d=' + encodeURIComponent(JSON.stringify(r)));
`;
writeFileSync(new URL('../shortcut.js', import.meta.url), safe(out));
console.log('shortcut.js written', out.length, 'chars');

// testing/page-check.js: a "Run JavaScript on Web Page" script for a diagnostic Shortcut. It returns a short
// report of what the reader sees on a product page (prices, crossed-out prices, photos, page data), to paste
// to Claude when a store reads wrong. No personal data: only the page's public product details.
const check = `/* Stashd page check: run on a product page in Safari (Shortcut: Run JavaScript on Web Page, then Copy to Clipboard).
   MADE BY scripts/build-shortcut.mjs: edit that file, not this one. */
${core}
var cut = function (x, n) { x = x == null ? '' : String(x).replace(/\\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
var cls = function (el) { var out = [], a = el; for (var i = 0; a && i < 3; i++, a = a.parentElement) out.push(a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (a.className && a.className.baseVal == null ? '.' + String(a.className).trim().split(/\\s+/).slice(0, 3).join('.') : '')); return out.join(' < '); };
var rep = { v: 1, url: location.href, title: document.title };
try { var rr = stashdRead(); rr.im = (rr.im || []).slice(0, 4); rep.read = rr; } catch (e) { rep.readError = String(e); }
rep.meta = []; document.querySelectorAll('meta[property^="og:"], meta[property^="product:"], meta[name^="twitter:image"], [itemprop=price], [itemprop=priceCurrency]').forEach(function (m) { rep.meta.push((m.getAttribute('property') || m.getAttribute('name') || m.getAttribute('itemprop')) + '=' + cut(m.getAttribute('content') || m.textContent, 90)); });
rep.ld = []; document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) { rep.ld.push(cut(s.textContent, 500)); });
rep.prices = []; document.querySelectorAll('body *').forEach(function (el) {
  if (rep.prices.length >= 14 || el.children.length > 2 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) return;
  var t = stashdTxt(el); if (t.length > 30 || !/\\d/.test(t) || !/[£$€¥₹]|AED|EGP|SAR|KWD|QAR|USD|EUR|GBP|LE|ج\\.م|د\\.إ|price/i.test(t + ' ' + el.className)) return;
  if (!el.getClientRects().length) return;
  rep.prices.push({ t: t, at: cls(el), struck: stashdStruck(el), skip: !!el.closest(SKIP) });
});
rep.imgs = []; document.querySelectorAll('img, picture source, [style*="background-image"]').forEach(function (el) {
  if (rep.imgs.length >= 14) return;
  var b = el.getBoundingClientRect(), src = el.tagName === 'SOURCE' ? stashdImgSrc(el) : el.tagName === 'IMG' ? stashdImgSrc(el) : ((el.getAttribute('style') || '').match(/url\\(["']?([^"')]+)/) || [])[1];
  if (!src || BAD_IMG.test(src) || (el.tagName !== 'SOURCE' && b.width < 100)) return;
  rep.imgs.push({ src: cut(src, 140), at: cls(el), w: Math.round(b.width), nw: el.naturalWidth || 0, skip: !!el.closest(SKIP) });
});
var all = ''; document.querySelectorAll('script:not([src])').forEach(function (s) { if (all.length < 4e6) all += s.textContent + '\\n'; });
rep.globals = (all.match(/(window\\.[A-Za-z_$][\\w$]*|__NEXT_DATA__|__NUXT__|drupalSettings|rawData|__INITIAL_STATE__|__PRELOADED_STATE__)\\s*=/g) || []).slice(0, 12);
rep.dataPrices = (all.match(/"[A-Za-z_]*[Pp]rice[A-Za-z_]*"\\s*:\\s*("[^"]{0,24}"|[\\d.]+|\\{[^{}]{0,80})/g) || []).slice(0, 16);
rep.dataImgs = (all.match(/https?:\\\\?\\/\\\\?\\/[^"'\\s]{5,120}\\.(?:jpe?g|png|webp)[^"'\\s]{0,40}/gi) || []).slice(0, 8);
var out = JSON.stringify(rep); if (out.length > 9000) out = out.slice(0, 9000) + '…';
/* Plain letters and numbers only (base64), so the clipboard and chat apps can't turn it into a link or cut it. */
completion('STASHDCHECK' + btoa(unescape(encodeURIComponent(out))));
`;
writeFileSync(new URL('../testing/page-check.js', import.meta.url), safe(check));
console.log('testing/page-check.js written', check.length, 'chars');
