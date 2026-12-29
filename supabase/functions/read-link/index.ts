// Stashd link reader + price checker (Supabase Edge Function "read-link"). Deploy with "Verify JWT" OFF:
// this file checks who is calling itself.
//   { url }                         signed-in user: read a product link (title, store, photo, price, old price, currency, stock, sizes)
//   { action: "refresh", item_id }  signed-in user: re-check one saved item's price and stock now
//   { action: "cron" }              the hourly scheduled job (header x-cron-secret): re-check items not checked for ~20 hours
// Runs on Supabase's servers, so it isn't blocked by the browser rules that stop a web page from reading other websites.
// Some big brands block automated reading even from servers; their saved price is then left as it is.
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const MAX_BYTES = 3_000_000;

type Product = {
  ok: boolean; source?: string; amazon?: boolean; title?: string; brand?: string; image_url?: string; images?: string[];
  price?: number | null; was_price?: number | null; currency?: string; sold_out?: boolean; sizes?: string[];
  error?: string; login?: boolean;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// Only public http(s) addresses: no localhost, private networks or bare IPs.
export function safeUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.startsWith("[")) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  u.username = ""; u.password = "";
  return u;
}

// A public-looking name can still point at a private address (e.g. evil.example -> 10.0.0.1, or the cloud's
// metadata server). Look up the name and refuse private, loopback, link-local and reserved addresses.
// Checked before every hop, redirects included.
export function privateIp(ip: string): boolean {
  const a = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const m4 = a.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m4) {
    const [x, y] = [+m4[1], +m4[2]];
    return x === 0 || x === 10 || x === 127 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254) ||
      (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 192 && y === 0) ||
      (x === 198 && (y === 18 || y === 19)) || x >= 224;
  }
  if (a.includes(":")) {
    return a === "::" || a === "::1" || /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || /^ff/.test(a) || a.startsWith("64:ff9b") || a.startsWith("2001:db8");
  }
  return true;   // not an address we understand: refuse
}

async function publicHost(host: string): Promise<boolean> {
  // deno-lint-ignore no-explicit-any
  const dns = (globalThis as any).Deno?.resolveDns;
  if (typeof dns !== "function") return true;   // runtime without DNS lookups: the name rules in safeUrl still apply
  const found: string[] = [];
  for (const kind of ["A", "AAAA"]) {
    try { found.push(...(await dns(host, kind)) as string[]); } catch { /* no records of this kind */ }
  }
  return found.length > 0 && !found.some(privateIp);
}

async function get(url: URL, accept: string, ms = 9000): Promise<{ status: number; type: string; text: string; url: URL } | null> {
  let cur = url;
  for (let hop = 0; hop < 5; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    if (!(await publicHost(cur.hostname))) { clearTimeout(t); return null; }
    let res: Response;
    try {
      res = await fetch(cur, {
        redirect: "manual", signal: ctrl.signal,
        headers: { "User-Agent": UA, "Accept": accept, "Accept-Language": "en-GB,en;q=0.9,ar;q=0.6" },
      });
    } catch { clearTimeout(t); return null; }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      clearTimeout(t);
      const next = safeUrl(new URL(res.headers.get("location")!, cur).href);
      if (!next) return null;
      cur = next; continue;
    }
    const reader = res.body?.getReader();
    let size = 0; const chunks: Uint8Array[] = [];
    if (reader) {
      while (true) {
        const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
        if (done || !value) break;
        size += value.length; chunks.push(value);
        if (size > MAX_BYTES) { await reader.cancel().catch(() => {}); break; }
      }
    }
    clearTimeout(t);
    const buf = new Uint8Array(size); let o = 0;
    for (const c of chunks) { buf.set(c.subarray(0, Math.min(c.length, size - o)), o); o += c.length; if (o >= size) break; }
    return { status: res.status, type: res.headers.get("content-type") || "", text: new TextDecoder().decode(buf), url: cur };
  }
  return null;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v).replace(/[^\d.,]/g, "");
  if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");   // 1.299,00
  else s = s.replace(/,/g, "");
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
function symbolCurrency(s: string) { return /£/.test(s) ? "GBP" : /€/.test(s) ? "EUR" : /\$/.test(s) ? "USD" : ""; }
// Up to 10 different photos; drops repeats of the same image at another size (?width=…) and tiny icons.
// Store back offices: their photo addresses don't open for shoppers (Sephora: bkwk-prd.my.commercecloud.salesforce.com).
const BAD_HOST = /^https?:\/\/[^/]*(commercecloud\.salesforce\.com|\.demandware\.net|sandbox|staging|localhost)[/:]/i;
export function uniqImages(list: string[]): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const u of list) {
    if (!u || /\.svg(\?|$)|logo|icon|sprite|placeholder/i.test(u) || BAD_HOST.test(u)) continue;
    // The same photo on two addresses (image server and the store's back office) counts once: compare the file.
    const key = u.replace(/^https?:/, "").replace(/[?#].*$/, "").replace(/_(\d+x\d*|\d*x\d+|small|medium|large|grande|compact|master)(?=\.\w+$)/i, "").split("/").slice(-2).join("/");
    if (seen.has(key)) continue;
    seen.add(key); out.push(u);
    if (out.length >= 10) break;
  }
  return out;
}
function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).trim();
}
function abs(u: unknown, base: URL): string {
  if (!u) return "";
  if (typeof u === "object") u = (u as Record<string, unknown>).url || (u as Record<string, unknown>).contentUrl || "";
  if (Array.isArray(u)) u = u[0];
  try { const r = new URL(String(u).replace(/^\/\//, "https://"), base); if (!/^https?:$/.test(r.protocol)) return ""; r.protocol = "https:"; return r.href; } catch { return ""; }
}

// 1) Shopify stores expose clean product data at /products/<handle>.js
async function shopify(u: URL): Promise<Product | null> {
  const m = u.pathname.match(/^(.*?\/products\/[^/?#]+)/);
  if (!m) return null;
  const r = await get(new URL(u.origin + m[1].replace(/\.(js|json|oembed)$/, "") + ".js"), "application/json");
  if (!r || r.status !== 200 || !/json|javascript/.test(r.type)) return null;
  let p: any; try { p = JSON.parse(r.text); } catch { return null; }
  if (!p || !p.title) return null;
  const vid = u.searchParams.get("variant");
  const v = vid ? (p.variants || []).find((x: any) => String(x.id) === vid) : null;
  const src = v || p;
  let currency = "";
  const c = await get(new URL(u.origin + "/cart.js"), "application/json", 4000);
  if (c && c.status === 200) { try { currency = JSON.parse(c.text).currency || ""; } catch { /* ignore */ } }
  const sizeOpt = (p.options || []).find((o: any) => /size|مقاس/i.test(o?.name || String(o)));
  const price = src.price != null ? src.price / 100 : null;
  const was = src.compare_at_price && src.compare_at_price > src.price ? src.compare_at_price / 100 : null;
  return {
    ok: true, source: "shopify", title: p.title, brand: p.vendor || "",
    image_url: abs((v && v.featured_image) || p.featured_image || (p.images || [])[0], u),
    images: uniqImages([(v && v.featured_image) || p.featured_image].concat(p.images || []).map((x: unknown) => abs(x, u))),
    price, was_price: was, currency, sold_out: src.available === false,
    sizes: sizeOpt?.values ? sizeOpt.values.map(String).slice(0, 20) : [],
  };
}

// A {...} block starting at src[i], strings and nesting respected.
function block(src: string, i: number): string {
  if (i < 0) return "";
  let d = 0, q = "", esc = false;
  for (let k = i; k < src.length && k < i + 400000; k++) {
    const ch = src[k];
    if (q) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === q) q = ""; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === "{") d++;
    else if (ch === "}") { d--; if (!d) return src.slice(i, k + 1); }
  }
  return "";
}

// Amazon (any country): no product data for Google, so read its own layout. Only this product's
// price box and gallery, never the service add-ons or "related products" strips.
function amazon(html: string, base: URL, out: Product) {
  if (!/amazon\.|amzn\./i.test(base.hostname) || !/id=["'](?:productTitle|title|ppd|dp)["']/.test(html)) return;
  const strip = (x = "") => decode(x.replace(/<[^>]*>/g, " ").replace(/\s+/g, " "));
  const t = strip(html.match(/id=["']productTitle["'][^>]*>([\s\S]*?)<\/span>/i)?.[1]) || strip(html.match(/id=["']title["'][^>]*>([\s\S]*?)<\/(?:span|h1)>/i)?.[1]);
  if (t) out.title = t;
  const by = strip(html.match(/id=["']bylineInfo["'][^>]*>([\s\S]*?)<\/a>/i)?.[1]);
  if (by) out.brand = by.replace(/^[^:]{0,30}:\s*/, "").replace(/^visit the\s+/i, "").replace(/\s+store$/i, "").trim();
  let now = "", was = "";
  const at = html.search(/id=["'](?:corePrice_feature_div|corePriceDisplay_desktop_feature_div|corePrice_desktop|corePrice_mobile_feature_div|corePriceDisplay_mobile_feature_div|apex_desktop|apex_offerDisplay_mobile|apex_mobile_feature_div)["']|class=["'][^"']*apex-core-price-identifier/);
  if (at >= 0) {
    const seg = html.slice(at, at + 30000);
    // One price: the hidden full text (a-offscreen), or symbol + whole + fraction on phone pages.
    const money = (chunk: string) => {
      const off = strip(chunk.match(/class=["']a-offscreen["'][^>]*>([^<]*)</)?.[1]);
      if (/\d/.test(off)) return off;
      const sym = strip(chunk.match(/class=["']a-price-symbol["'][^>]*>([^<]*)</)?.[1]);
      const whole = (chunk.match(/class=["']a-price-whole["'][^>]*>([\d.,\s]*)/)?.[1] || "").replace(/[.,\s]+$/, "");
      const frac = chunk.match(/class=["']a-price-fraction["'][^>]*>(\d*)/)?.[1];
      return whole ? sym + whole + (frac ? "." + frac : "") : "";
    };
    const starts = [...seg.matchAll(/<span[^>]*class=["']a-price(?![\w-])([^"']*)["']([^>]*)>/g)];
    for (let k = 0; k < starts.length; k++) {
      const m = starts[k], end = k + 1 < starts.length ? starts[k + 1].index! : m.index! + 800;
      const strike = /a-text-price/.test(m[1]) || /data-a-strike/.test(m[2]);
      const val = money(seg.slice(m.index!, Math.min(end, m.index! + 800)));
      if (!val) continue;
      const before = seg.slice(Math.max(0, m.index! - 300), m.index!);
      if (/basisPrice|pricePerUnit|unitPrice/.test(before.slice(-200)) && !strike) continue;
      if (!strike && !now) now = val;
      else if (strike && now && !was) was = val;
      if (now && was) break;
    }
  }
  if (!now) {
    const v = html.match(/id=["']twister-plus-price-data-input["'][^>]*value=["']([^"']+)["']/i)?.[1];
    if (v) { try { const d = JSON.parse(decode(v)); const g = [].concat(d.desktop_buybox_group_1 || d[Object.keys(d)[0]])[0] as any; if (g?.displayPrice) now = g.displayPrice; } catch { /* ignore */ } }
  }
  if (now) {
    out.price = num(now); out.was_price = was ? num(was) : null;
    out.currency = (now.match(/[A-Z]{3}/)?.[0]) || symbolCurrency(now) || out.currency;
  } else {
    const bp = html.match(/id=["']attach-base-product-price["'][^>]*value=["']([^"']+)["']/i)?.[1];
    const bc = html.match(/id=["']attach-currency-of-preference["'][^>]*value=["']([A-Z]{3})["']/i)?.[1];
    if (bp) { out.price = num(bp); if (bc) out.currency = bc; }
  }
  const av = strip(html.match(/id=["']availability["'][^>]*>([\s\S]{0,400}?)<\/div>/i)?.[1]);
  out.sold_out = /id=["']outOfStock["']/.test(html) || /currently unavailable|out of stock|غير متوفر|غير متاح/i.test(av);
  // Gallery data: phone pages list every colour as JSON ("large" first); computer pages use 'initial'
  // with single quotes ("hiRes" first). One photo per entry: hiRes, else large.
  const ims: string[] = [];
  const gi = html.search(/["']colorImages["']\s*:\s*\{/);
  const data = gi >= 0 ? block(html, html.indexOf("{", gi)) : "";
  const color = html.match(/["']landingAsinColor["']\s*:\s*["']([^"']*)["']/)?.[1];
  let gallery: any[] | null = null;
  try { const all = JSON.parse(data); gallery = all.initial || (color && all[color]) || all[Object.keys(all)[0]]; } catch { /* not JSON */ }
  if (Array.isArray(gallery)) gallery.forEach((x) => { if (x && (x.hiRes || x.large)) ims.push(x.hiRes || x.large); });
  else {
    let cur: Record<string, string> = {};
    for (const m of data.matchAll(/"(large|hiRes)"\s*:\s*(null|"[^"]*")/g)) {
      cur[m[1]] = m[2] === "null" ? "" : JSON.parse(m[2]);
      if ("large" in cur && "hiRes" in cur) { ims.push(cur.hiRes || cur.large); cur = {}; }
    }
  }
  if (!ims.length) {
    const hi = html.match(/id=["']landingImage["'][^>]*data-old-hires=["']([^"']+)["']/i)?.[1] || html.match(/data-a-hires=["']([^"']+)["']/i)?.[1];
    if (hi) ims.push(hi);
  }
  const seen = new Set<string>(), list: string[] = [];
  for (let u of ims) {
    if (!/\/images\/I\//.test(u) || /play-icon|video|sprite|pixel/i.test(u)) continue;
    u = u.replace(/\._[^/]*_\.(jpe?g|png|webp|gif)$/i, ".$1");
    const id = u.match(/\/I\/([^./]+)/)?.[1];
    if (!id || seen.has(id)) continue; seen.add(id); list.push(u);
  }
  if (list.length) { out.image_url = list[0]; out.images = list.slice(0, 10); }
  out.amazon = true;
}

// Sales the page's data for Google doesn't show (it often keeps the regular price, e.g. H&M Middle East),
// read from the usual sale / old-price labels; and <picture> galleries for pages with few photos.
// Is this spot of the page inside a link to a different product (an ad or a related product's card)?
function otherProduct(html: string, at: number, base: URL): boolean {
  const open = html.lastIndexOf("<a ", at), close = html.lastIndexOf("</a>", at);
  if (open < 0 || close > open) return false;
  const href = html.slice(open, open + 600).match(/href=["']([^"']+)["']/i)?.[1];
  if (!href || /^(#|javascript:)/i.test(href)) return false;
  try { return new URL(decode(href), base).pathname.replace(/\/+$/, "") !== base.pathname.replace(/\/+$/, ""); } catch { return false; }
}

function saleAndGallery(html: string, base: URL, out: Product) {
  const val = (re: RegExp, src = html) => {
    const m = src.match(re);
    if (!m) return null;
    const text = m[1].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);   // the first number inside the label
    return /\d/.test(text) ? num(text.match(/\d[\d.,]*/)?.[0]) : null;
  };
  // Sale + old price labels, read as pairs that sit next to each other (within ~800 characters), never from a card
  // that links to another product (ads, "market" tiles, related strips: noon showed an ad's price as the sale price).
  const labels = (re: RegExp) => [...html.matchAll(re)].map((m) => ({ at: m.index || 0, n: val(new RegExp(re.source, "i"), m[0]) }))
    .filter((x) => x.n != null && !otherProduct(html, x.at, base)) as { at: number; n: number }[];
  const sales = labels(/class=["'][^"']*(?<!has--)(?:special--price|sale-price|price--sale|price-sale|final-price|price--final|now-price|price-now|price--current)[^"']*["'][^>]*>([\s\S]{0,300})/gi);
  const olds = labels(/class=["'][^"']*(?:has--special--price|old-price|price--old|was-price|price-was|compare-at|price--compare|regular-price|price--regular|original-price)[^"']*["'][^>]*>([\s\S]{0,300})/gi);
  const near = (p: number, q: number, x: number) => Math.abs(p - q) / Math.max(p, q) < x;
  let pair: { sale: number; old: number } | null = null;
  for (const sl of sales) {
    for (const od of olds) {
      if (Math.abs(sl.at - od.at) > 800 || !(od.n > sl.n * 1.005 && od.n < sl.n * 5)) continue;
      // Best: the shown price is the product data's price (keep it, add the old one). Else: the data holds the old price (H&M).
      if (out.price == null || near(sl.n, out.price, 0.02)) { pair = { sale: sl.n, old: od.n }; break; }
      if (!pair && near(od.n, out.price, 0.02)) pair = { sale: sl.n, old: od.n };
    }
    if (pair && (out.price == null || near(pair.sale, out.price, 0.02))) break;
  }
  if (pair) { out.price = pair.sale; out.was_price = pair.old; }
  const distinct = new Set((out.images || []).concat(out.image_url || "").filter(Boolean).map((u) => u.replace(/[?#].*$/, "")));
  if (distinct.size >= 3) return;
  const gal: string[] = [];
  for (const m of html.matchAll(/<(?:source|img)\b[^>]*?\s(?:data-srcset|srcset|data-src|data-zoom-image)=["']([^"']+)["']/gi)) {
    // "url 1x, url 2x": addresses may contain commas, so take the last address before a descriptor.
    const words = decode(m[1]).trim().split(/\s+/);
    let best = "", bw = 0;
    for (let k = 0; k < words.length;) {
      let url = words[k], w = 1;
      if (!/,$/.test(url) && words[k + 1] && /^[\d.]+[wx],?$/.test(words[k + 1])) { w = parseFloat(words[k + 1]); k += 2; } else k += 1;
      url = url.replace(/,$/, "");
      if (url && w >= bw) { bw = w; best = url; }
    }
    if (best) gal.push(abs(best, base));
  }
  const codes = ((out.image_url || "").replace(/^https?:\/\/[^/]+/, "") + " " + base.pathname).match(/\d{6,}/g) || [];
  if (!codes.length) return;                          // without a product code we can't tell its photos from others
  // Photos listed only in the page's own data (e.g. Sephora's Next.js data: "https:\/\/…\/P1000215657_2.jpg?sw=1248\u0026…").
  const data = html.replace(/\\u0026/g, "&").replace(/\\\//g, "/");
  for (const m of data.matchAll(/https:\/\/[^"'\s\\<>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s\\<>]*)?/gi)) gal.push(m[0]);
  const same = gal.filter((u) => codes.some((c) => u.includes(c)));
  if (same.length) out.images = uniqImages([out.image_url || ""].concat(out.images || [], same));
}

// 2) Any page: product data published for Google (JSON-LD) and social previews (Open Graph)
// Temu shows products on the web only after signing in: shared links land on login.html?from=<product page>,
// which still carries the product's photos. Keep those; the price has to be typed.
function temuLogin(base: URL): Product | null {
  if (!/(^|\.)temu\.com$/i.test(base.hostname)) return null;
  try {
    const from = /\/login\.html$/i.test(base.pathname) ? new URL(base.searchParams.get("from") || "") : base;
    if (!from.searchParams.get("goods_id")) return null;
    // share_img is Temu's "Shop on Temu" promo card (photo + price banner): only when there's no product photo.
    const ok = (u: string | null): u is string => !!u && /^https:\/\//.test(u);
    const t = from.searchParams.get("thumb_url"), sh = from.searchParams.get("share_img");
    const images = ok(t) ? [t] : ok(sh) ? [sh] : [];
    return { ok: true, login: true, title: "", brand: "Temu", image_url: images[0] || "", images, price: null, was_price: null, currency: "", sold_out: false, sizes: [] };
  } catch { return null; }
}

export function parseHtml(html: string, base: URL): Product {
  const temu = temuLogin(base); if (temu) return temu;
  // Every og:image on the page (stores often list several)
  const ogImgs = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image)["'][^>]*>/gi)]
    .map((m) => m[0].match(/content=["']([^"']*)["']/i)?.[1] || "").filter(Boolean).map((x) => abs(decode(x), base));
  const meta = (name: string) => {
    const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name.replace(/[:.]/g, "\\$&")}["'][^>]*>`, "i");
    const tag = html.match(re)?.[0];
    const c = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    return c ? decode(c) : "";
  };
  const out: Product = {
    ok: false, source: "page",
    title: meta("og:title") || meta("twitter:title") || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || ""),
    brand: meta("og:site_name") || meta("product:brand"),
    image_url: abs(meta("og:image") || meta("og:image:secure_url") || meta("twitter:image"), base),
    price: num(meta("product:price:amount") || meta("og:price:amount") || meta("price")),
    was_price: null,
    currency: meta("product:price:currency") || meta("og:price:currency") || meta("priceCurrency"),
    sold_out: /out ?of ?stock|sold ?out/i.test(meta("product:availability") || meta("og:availability")),
    sizes: [],
  };
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const nodes: any[] = [];
  const walk = (x: any) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(walk);
    nodes.push(x);
    if (x["@graph"]) walk(x["@graph"]);
    if (x.hasVariant) walk(x.hasVariant);
  };
  for (const b of blocks) { try { walk(JSON.parse(b.trim())); } catch { /* skip bad JSON */ } }
  const isProduct = (n: any) => /Product|ProductGroup/.test([].concat(n["@type"] || []).join(" "));
  const prod = nodes.find(isProduct);
  if (prod) {
    const offers = ([] as any[]).concat(prod.offers || []).flatMap((o: any) => o?.offers ? [].concat(o.offers) : [o]);
    const variants = ([] as any[]).concat(prod.hasVariant || []);
    const allOffers = offers.concat(variants.flatMap((v: any) => [].concat(v.offers || [])));
    const o = allOffers.find((x: any) => x && (x.price != null || x.lowPrice != null)) || {};
    out.title = prod.name ? decode(String(prod.name)) : out.title;
    out.brand = (prod.brand && (prod.brand.name || (typeof prod.brand === "string" ? prod.brand : ""))) || out.brand;
    const ldImgs = ([] as any[]).concat(prod.image || []).concat(variants.flatMap((v: any) => [].concat(v.image || []))).map((x: unknown) => abs(x, base));
    out.image_url = ldImgs[0] || out.image_url;
    out.images = uniqImages(ldImgs.concat(ogImgs));
    if (out.price == null) out.price = num(o.price ?? o.lowPrice);
    out.currency = out.currency || o.priceCurrency || "";
    const spec = ([] as any[]).concat(o.priceSpecification || []).find((s: any) => /ListPrice|StrikethroughPrice/i.test(String(s?.priceType || "")));
    if (spec) out.was_price = num(spec.price);
    if (allOffers.length) out.sold_out = allOffers.every((x: any) => /OutOfStock|SoldOut|Discontinued/i.test(String(x?.availability || "")));
    const sizes = variants.map((v: any) => v.size).filter(Boolean).map(String);
    if (sizes.length) out.sizes = [...new Set(sizes)].slice(0, 20);
  }
  // Microdata: <span itemprop="price" content="22.00">
  if (out.price == null) {
    const ip = html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']/i) || html.match(/content=["']([^"']+)["'][^>]*itemprop=["']price["']/i);
    if (ip) out.price = num(ip[1]);
    const ic = html.match(/itemprop=["']priceCurrency["'][^>]*content=["']([A-Za-z]{3})["']/i);
    if (ic && !out.currency) out.currency = ic[1];
  }
  // Price data the page loads for its own app (e.g. Sephora: "listPrice":"$22.00")
  if (out.price == null) {
    const sale = html.match(/"(?:salePrice|currentPrice|finalPrice)"\s*:\s*"?([£$€]?\s?\d[\d.,]*)/i);
    const list = html.match(/"(?:listPrice|regularPrice|originalPrice)"\s*:\s*"?([£$€]?\s?\d[\d.,]*)/i) || html.match(/"price"\s*:\s*"([£$€]\s?\d[\d.,]*)"/i);
    const pick = sale || list;
    if (pick) {
      out.price = num(pick[1]);
      if (sale && list) out.was_price = num(list[1]);
      if (!out.currency) out.currency = symbolCurrency(pick[1]);
    }
  }
  amazon(html, base, out);
  if (!out.amazon) saleAndGallery(html, base, out);
  if (out.was_price != null && out.price != null && out.was_price <= out.price) out.was_price = null;
  out.images = out.amazon ? out.images : uniqImages([out.image_url || ""].concat(out.images || [], ogImgs));
  delete out.amazon;
  if (!out.image_url || BAD_HOST.test(out.image_url)) out.image_url = (out.images || [])[0] || "";   // never a cover that won't open
  out.title = (out.title || "").slice(0, 200);
  out.ok = !!out.title && !/access denied|just a moment|attention required|robot|captcha/i.test(out.title);
  return out;
}

export async function readLink(u: URL): Promise<Product> {
  const s = await shopify(u).catch(() => null);
  if (s) return s;
  // Temu blocks servers and hides prices until you sign in: take the photos the link itself carries.
  const tm = temuLogin(u); if (tm) return tm;
  const r = await get(u, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8");
  if (!r) return { ok: false, error: "unreachable" };
  if (r.status === 403 || r.status === 429 || r.status === 503) return { ok: false, error: "blocked" };
  if (r.status !== 200 || !/html/i.test(r.type)) return { ok: false, error: "not_a_page" };
  const p = parseHtml(r.text, r.url);
  if (!p.ok) return { ok: false, error: "no_product" };
  if (p.currency) p.currency = p.currency.toUpperCase().slice(0, 3);
  return p;
}

/* ---------------- price checks ---------------- */
type Item = Record<string, any>;
type Note = { kind: "price_drop" | "price_up" | "back_in_stock" | "sold_out"; old_price: number | null; new_price: number | null; currency: string | null };
// conv: the owner's profile currency, and the old / new price converted into it (null if no rate).
type Conv = { home: string; oldHome: number | null; newHome: number | null };

// What changes for a saved item after re-reading its page. Pure, so it's easy to test.
export function planUpdate(item: Item, res: Product, now: string, conv: Conv = { home: "", oldHome: null, newHome: null }) {
  const upd: Record<string, unknown> = { last_checked_at: now, check_status: res.ok ? "ok" : (res.error || "failed") };
  const notes: Note[] = [];
  if (!res.ok) return { upd, notes, hist: null as Record<string, unknown> | null };   // blocked / unreadable: keep the saved price
  const itemCur = String(item.currency || "").toUpperCase(), resCur = String(res.currency || "").toUpperCase();
  const newCur = resCur || itemCur;
  const currencyChanged = !!itemCur && !!resCur && itemCur !== resCur;
  // A different currency almost always means the store showed the server its prices for another country
  // (Shein, Temu, H&M… price by location; the server isn't where the shopper is). Keep the saved price;
  // the app re-checks on the phone, which sees the shopper's own prices.
  if (currencyChanged) {
    upd.check_status = "other_currency";
    return { upd, notes, hist: null as Record<string, unknown> | null };
  }
  const old = item.price == null ? null : Number(item.price);
  if (res.price != null && (currencyChanged || old == null || Math.abs(old - res.price) >= 0.01)) {
    upd.price = res.price; upd.price_changed_at = now;
    // Old price: the store's pre-sale price if it shows a sale; otherwise the price before this update.
    const storeSale = res.was_price != null && res.was_price > res.price ? res.was_price : null;
    upd.was_price = storeSale ?? (currencyChanged ? null : old);
    if (newCur && newCur !== itemCur) upd.currency = newCur;
    if (!currencyChanged) {
      upd.prev_price = old;
      if (old != null) notes.push({ kind: res.price < old ? "price_drop" : "price_up", old_price: old, new_price: res.price, currency: newCur || null });
    } else {
      upd.prev_price = null;                                                          // old and new prices aren't comparable directly…
      const { oldHome, newHome, home } = conv;                                         // …so compare them in the profile currency (ignore < 2% rate noise)
      if (oldHome && newHome != null && Math.abs(newHome - oldHome) / oldHome > 0.02) {
        notes.push({ kind: newHome < oldHome ? "price_drop" : "price_up", old_price: oldHome, new_price: newHome, currency: home || null });
      }
    }
  }
  else if (res.price != null && res.was_price != null && res.was_price > res.price && Number(item.was_price) !== res.was_price) {
    upd.was_price = res.was_price;
  }
  // Converted price, always in the owner's current profile currency
  if (conv.home && conv.newHome != null && (upd.price != null || item.home_currency !== conv.home)) {
    upd.home_price = conv.newHome; upd.home_currency = conv.home;
  }
  if (typeof res.sold_out === "boolean" && res.sold_out !== !!item.sold_out) {
    upd.sold_out = res.sold_out;
    notes.push({ kind: res.sold_out ? "sold_out" : "back_in_stock", old_price: null, new_price: (upd.price as number) ?? old, currency: newCur || null });
  }
  const hist = { item_id: item.id, price: (upd.price as number) ?? old, currency: (upd.currency as string) || itemCur || null, sold_out: (upd.sold_out as boolean) ?? !!item.sold_out, checked_at: now };
  return { upd, notes, hist };
}

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
// deno-lint-ignore no-explicit-any
let _admin: any = null;
// deno-lint-ignore no-explicit-any
function admin(): any { return _admin ??= createClient(SB_URL, SERVICE_KEY, { auth: { persistSession: false } }); }
function bearer(req: Request) { return (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim(); }
async function signedInUser(req: Request) {
  const token = bearer(req);
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error || !data?.user ? null : { user: data.user, token };
}

const rateCache = new Map<string, Record<string, number>>();
async function toHome(amount: number, from: string, home: string): Promise<number | null> {
  if (!from || !home || from === home) return amount;
  if (!rateCache.has(home)) {
    const r = await get(new URL("https://open.er-api.com/v6/latest/" + encodeURIComponent(home)), "application/json", 6000);
    try { const j = r && r.status === 200 ? JSON.parse(r.text) : null; if (j?.rates) rateCache.set(home, j.rates); } catch { /* ignore */ }
  }
  const rate = rateCache.get(home)?.[from];
  return rate ? Math.round(amount / rate * 100) / 100 : null;
}

// Re-read one item and save what changed. Notifications only for scheduled checks (the user sees manual ones right away).
// The owner's currency from their profile (falls back to what the item was converted to before).
const profileCurrency = new Map<string, string>();
async function ownerCurrency(item: Item): Promise<string> {
  if (!profileCurrency.has(item.user_id)) {
    const { data } = await admin().from("profiles").select("currency").eq("id", item.user_id).maybeSingle();
    profileCurrency.set(item.user_id, String(data?.currency || "").toUpperCase());
  }
  return profileCurrency.get(item.user_id) || String(item.home_currency || "").toUpperCase();
}

// Re-read one item and save what changed. Notifications only for scheduled checks (the user sees manual ones right away).
async function checkItem(item: Item, notify: boolean) {
  const u = safeUrl(item.url || "");
  const res: Product = u ? await readLink(u).catch(() => ({ ok: false, error: "failed" })) : { ok: false, error: "bad_url" };
  const now = new Date().toISOString();
  const home = await ownerCurrency(item);
  const itemCur = String(item.currency || "").toUpperCase();
  const newCur = String(res.currency || "").toUpperCase() || itemCur;
  const conv: Conv = { home, oldHome: null, newHome: null };
  if (home && res.ok) {
    conv.oldHome = item.home_currency === home && item.home_price != null ? Number(item.home_price)
      : item.price != null ? await toHome(Number(item.price), itemCur || home, home) : null;
    conv.newHome = res.price != null ? await toHome(res.price, newCur || home, home) : conv.oldHome;
  }
  const { upd, notes, hist } = planUpdate(item, res, now, conv);
  const { data: saved } = await admin().from("items").update(upd).eq("id", item.id).select("*").maybeSingle();
  if (hist) await admin().from("price_history").insert(hist);
  if (notify && notes.length && !item.bought) {
    await admin().from("notifications").insert(notes.map((n) => ({
      user_id: item.user_id, item_id: item.id, kind: n.kind, old_price: n.old_price, new_price: n.new_price,
      currency: n.currency, title: String(item.title || "").slice(0, 140),
    })));
    await sendPush(item, notes).catch(() => { /* a failed push never blocks the price check */ });
  }
  return { status: String(upd.check_status), item: saved || { ...item, ...upd }, changes: notes };
}

// Push to the owner's phones through Expo's push service (tokens saved by the app, supabase/011_push.sql).
const PUSH_TITLE: Record<string, string> = { price_drop: "Price drop ↓", price_up: "Price went up", back_in_stock: "Back in stock!", sold_out: "Now sold out" };
function fmtMoney(n: number | null | undefined, cur: string | null | undefined) {
  return n == null ? "" : (cur ? cur + " " : "") + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
// deno-lint-ignore no-explicit-any
export async function sendPush(item: Item, notes: any[]) {
  const { data: rows } = await admin().from("push_tokens").select("token").eq("user_id", item.user_id);
  if (!rows?.length) return;
  const name = String(item.title || "An item in your stash").slice(0, 80);
  const n = notes.find((x) => x.kind === "price_drop" || x.kind === "back_in_stock") || notes[0];
  const body = n.kind === "price_drop" || n.kind === "price_up"
    ? `${name}: now ${fmtMoney(n.new_price, n.currency)} (was ${fmtMoney(n.old_price, n.currency)})`
    : name;
  const messages = rows.map((r: { token: string }) => ({ to: r.token, title: PUSH_TITLE[n.kind] || "Stashd", body, sound: "default", data: { item_id: item.id } }));
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST", headers: { "accept": "application/json", "content-type": "application/json" }, body: JSON.stringify(messages),
  });
  const out = await res.json().catch(() => null);
  // Forget phones that uninstalled the app or turned notifications off.
  // deno-lint-ignore no-explicit-any
  const gone = (out?.data || []).map((tk: any, i: number) => (tk?.details?.error === "DeviceNotRegistered" ? messages[i].to : null)).filter(Boolean);
  if (gone.length) await admin().from("push_tokens").delete().in("token", gone);
}

async function runCron(req: Request) {
  const given = req.headers.get("x-cron-secret") || "";
  const { data: sec } = await admin().from("app_secrets").select("value").eq("name", "cron").maybeSingle();
  if (!given || !sec?.value || given !== sec.value) return json({ ok: false, error: "auth" }, 401);
  const cutoff = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
  const { data: items, error } = await admin().from("items").select("*").eq("bought", false).not("url", "is", null)
    .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`).order("last_checked_at", { ascending: true, nullsFirst: true }).limit(40);
  if (error) return json({ ok: false, error: error.message }, 500);
  let changed = 0;
  const queue = [...(items || [])];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) { const it = queue.shift()!; const r = await checkItem(it, true).catch(() => null); if (r?.changes.length) changed++; }
  }));
  return json({ ok: true, checked: items?.length || 0, changed });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  let body: { url?: string; action?: string; item_id?: string } = {};
  try { body = await req.json(); } catch { /* empty */ }
  try {
    if (body.action === "cron") return await runCron(req);
    const who = await signedInUser(req);
    if (!who) return json({ ok: false, error: "auth" }, 401);
    if (body.action === "refresh") {
      // Read the item as the user, so they can only refresh items they're allowed to see and edit.
      // deno-lint-ignore no-explicit-any
      const db: any = createClient(SB_URL, ANON_KEY || SERVICE_KEY, { global: { headers: { Authorization: `Bearer ${who.token}` } }, auth: { persistSession: false } });
      const { data: item } = await db.from("items").select("*").eq("id", body.item_id || "").maybeSingle();
      if (!item) return json({ ok: false, error: "not_found" }, 404);
      const role = item.user_id === who.user.id ? "owner" : (await db.rpc("board_role", { bid: item.board_id })).data;
      if (!["owner", "editor"].includes(role)) return json({ ok: false, error: "auth" }, 403);
      return json({ ok: true, ...(await checkItem(item, false)) });
    }
    const u = safeUrl(body.url || "");
    if (!u) return json({ ok: false, error: "bad_url" }, 400);
    return json(await readLink(u));
  } catch (e) { return json({ ok: false, error: "failed", detail: String((e as Error)?.message || e).slice(0, 200) }); }
}

Deno.serve(handler);
