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
var rep = { v: 1, url: location.href, title: document.title, lang: navigator.language, tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone, ua: navigator.userAgent.slice(0, 120) };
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
var out = JSON.stringify(rep);
/* Too long: shorten the lists (never cut the text, so the report stays readable). */
['ld', 'dataImgs', 'imgs', 'meta', 'dataPrices', 'prices'].forEach(function (k) { if (out.length > 12000 && rep[k]) { rep[k] = rep[k].slice(0, 4).map(function (x) { return typeof x === 'string' ? cut(x, 160) : x; }); out = JSON.stringify(rep); } });
/* Plain letters and numbers only (base64), so the clipboard and chat apps can't turn it into a link or cut it. */
completion('STASHDCHECK' + btoa(unescape(encodeURIComponent(out))));
`;
writeFileSync(new URL('../testing/page-check.js', import.meta.url), safe(check));

// mobile/src/lib/page-report.ts: the same report, run by the app's hidden on-phone reader ("Send a page report" on Add).
// It waits ~6 s for the page to fill in, then posts the report back to the app.
const body = check.slice(check.indexOf('*/') + 2).replace("completion('STASHDCHECK'", "window.ReactNativeWebView.postMessage('STASHDCHECK'");
const report = '/** MADE BY scripts/build-shortcut.mjs (from page-core.ts): edit those, not this file. */\n' +
  'export const REPORT_SCRIPT = String.raw`(function () {\n  if (window.__stashdReport) return; window.__stashdReport = 1;\n  function run() {\n' +
  safe(body) + '\n  }\n  function later() { setTimeout(function () { try { run(); } catch (e) { window.ReactNativeWebView.postMessage(\'STASHDCHECK-ERROR \' + e); } }, 6000); }\n' +
  "  if (document.readyState !== 'loading') later(); else document.addEventListener('DOMContentLoaded', later);\n})(); true;`;\n";
if (report.slice(report.indexOf('`') + 1, report.lastIndexOf('`')).includes('`')) throw new Error('backtick in report script');
writeFileSync(new URL('../mobile/src/lib/page-report.ts', import.meta.url), report);
console.log('mobile/src/lib/page-report.ts written', report.length, 'chars');
console.log('testing/page-check.js written', check.length, 'chars');

// extension/reader.js: the same reader for the "Save to Stashd" browser extension (Chrome, Edge, Brave).
// The extension runs it in the page when you click; its last line is the result it hands back.
const ext = `/* Stashd browser extension: reads the product on this page when you click Save to Stashd.
   MADE BY scripts/build-shortcut.mjs from mobile/src/lib/page-core.ts: edit that file, not this one. */
${core}
(function () { var r = stashdRead(); delete r.vis; return r; })();
`;
writeFileSync(new URL('../extension/reader.js', import.meta.url), ext);

// bookmarklet.txt: a "Save to Stashd" bookmark for any desktop browser (drag it to the bookmarks bar).
const bm = `(function(){var STASHD='https://stashdteam.github.io/stashd-app/';${core}
var r=stashdRead();delete r.vis;window.open(STASHD+'?d='+encodeURIComponent(JSON.stringify(r)),'_blank');})();`;
writeFileSync(new URL('../extension/bookmarklet.txt', import.meta.url), 'javascript:' + encodeURIComponent(bm.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n')));
console.log('extension/reader.js and bookmarklet written');
