// App ↔ website check: runs the same test stash through the website (in Chromium, with a fake
// Supabase) and through the phone app's rules (mobile/src/lib/totals.ts), and compares what
// each shows under To buy / Bought and on the budget card. Run: node scripts/parity-check.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'mobile/package.json'));
const ts = require('typescript');
const { chromium } = createRequire(import.meta.url)('playwright');

// ---- the phone app's rules, compiled from TypeScript ----
const src = fs.readFileSync(path.join(ROOT, 'mobile/src/lib/totals.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
const mod = { exports: {} }; new Function('module', 'exports', js)(mod, mod.exports);
const { stashSummary, budgetNumbers } = mod.exports;
// Same as useHomeAmount() in mobile/src/lib/data.ts, with no exchange rates loaded.
const CUR = 'EGP';
const homeAmt = (it) => it.price == null ? null : (!it.currency || it.currency === CUR) ? Number(it.price)
  : (it.home_currency === CUR && it.home_price != null) ? Number(it.home_price) : null;
const whole = (n) => CUR + ' ' + Math.round(n).toLocaleString('en-US', { maximumFractionDigits: 0 });

// ---- one test stash ----
const boards = [
  { id: 'b1', user_id: 'me', name: 'Outfits', in_budget: true, budget: 20000 },
  { id: 'b2', user_id: 'me', name: 'Gifts', in_budget: false, budget: null },
  { id: 'b3', user_id: 'me', name: 'Home', in_budget: true, budget: null },
  { id: 'b4', user_id: 'me', name: 'Watch', in_budget: false, budget: 5000 },
];
let n = 0;
const it = (board_id, price, extra = {}) => ({ id: 'i' + (++n), user_id: 'me', board_id, title: 'Item ' + n, price, currency: 'EGP', created_at: '2026-12-' + String(10 + n).padStart(2, '0'), ...extra });
const items = [
  it('b1', 2450), it('b1', 1100), it('b1', 7000, { bought: true }),
  it('b1', 100, { currency: 'GBP', home_price: 6962, home_currency: 'EGP' }),
  it('b1', 547, { currency: 'SAR' }),                    // no rate yet
  it('b2', 1500), it('b2', 300, { bought: true }),
  it('b3', 900), it('b3', 1200, { in_budget: false }), it('b3', null),
  it('b4', 4000),
];

const cases = [['all', 'tobuy'], ['all', 'bought'], ['b1', 'tobuy'], ['b1', 'bought'], ['b2', 'tobuy'], ['b2', 'bought'], ['b3', 'tobuy'], ['b4', 'tobuy']];

function appView(board, tab) {
  const own = new Set(boards.map((b) => b.id));
  const inBoard = items.filter((i) => own.has(i.board_id) && (board === 'all' || i.board_id === board));
  const tabItems = inBoard.filter((i) => (tab === 'bought') === !!i.bought);
  const s = stashSummary({ tab, tabItems, board, ownBoards: boards, sharedBoard: false, cur: CUR, homeAmt });
  const b = boards.find((x) => x.id === board);
  const hasAmount = b && b.budget != null && b.budget !== '';
  let card = 'none';
  if (s.budgetCard && hasAmount) { const k = budgetNumbers(inBoard, Number(b.budget), homeAmt); card = `${whole(Math.abs(k.left))} ${k.left < 0 ? 'over' : 'left'} | Spent ${whole(k.spent)} | Planned ${whole(k.planned)} | of ${whole(Number(b.budget))}`; }
  else if (s.budgetCard) card = 'add';
  return { row: s.show ? `${s.label} ${whole(s.sum)}${s.notes.length ? ' (' + s.notes.join(' · ') + ')' : ''}` : 'none', card };
}

// ---- the website ----
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': /\.js$/.test(f) ? 'application/javascript' : /\.css$/.test(f) ? 'text/css' : /\.svg$/.test(f) ? 'image/svg+xml' : 'text/html' });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route(/cdn\.jsdelivr\.net/, (r) => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'testing/fake-supabase.js'), 'utf8') }));
await page.route(/supabase\.co|er-api|currency-api|fonts\./, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.addInitScript(({ boards, items }) => {
  localStorage.setItem('stashd:sort', JSON.stringify('new'));
  window.DB = { profiles: [{ id: 'me', username: 'tester', name: 'Tester', currency: 'EGP' }], boards, items, follows: [], board_saves: [], board_members: [], notifications: [], blocks: [] };
  window.RPC = { my_blocks: () => ({ data: [], error: null }) };
}, { boards, items });
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForSelector('.seg');

async function webView(board, tab) {
  await page.click(`[data-board="${board}"]`); await page.waitForTimeout(150);
  await page.click(`[data-tab="${tab}"]`); await page.waitForTimeout(150);
  return page.evaluate(() => {
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const sum = document.querySelector('.sum');
    const row = sum ? `${t(sum.querySelector('span'))} ${t(sum.querySelector('strong'))}${sum.querySelector('small') ? ' (' + t(sum.querySelector('small')) + ')' : ''}` : 'none';
    const b = document.querySelector('.budget');
    let card = 'none';
    if (b && b.classList.contains('empty')) card = 'add';
    else if (b) { const l = [...b.querySelectorAll('.blegend > span')].map(t); card = `${t(b.querySelector('.brow b'))} ${t(b.querySelector('.brow > span'))} | ${l[0]} | ${l[1]} | ${l[2]}`; }
    return { row, card };
  });
}

let bad = 0;
for (const [board, tab] of cases) {
  const w = await webView(board, tab), a = appView(board, tab);
  // The website writes the number without the currency in the legend ("Spent 7,000"); compare numbers only there.
  const norm = (s) => s.replace(/EGP /g, '');
  const same = w.row === a.row && norm(w.card) === norm(a.card);
  if (!same) bad++;
  const name = (board === 'all' ? 'All' : boards.find((b) => b.id === board).name) + ' · ' + (tab === 'tobuy' ? 'To buy' : 'Bought');
  console.log(`${same ? 'SAME' : 'DIFF'}  ${name}\n      web: ${w.row}  [card: ${w.card}]\n      app: ${a.row}  [card: ${a.card}]`);
}
if (errors.length) { console.log('Website errors:', errors); bad++; }
await browser.close(); server.close();
console.log(bad ? `\n${bad} difference(s).` : '\nApp and website match.');
process.exit(bad ? 1 : 0);
