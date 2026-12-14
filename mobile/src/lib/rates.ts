import AsyncStorage from '@react-native-async-storage/async-storage';

// Exchange rates: ExchangeRate-API open access (attribution "Rates By Exchange Rate API" required),
// backup currency-api. Cached on the phone for 12 hours. Same sources as the website.
const mem: Record<string, { t: number; r: Record<string, number> }> = {};

export async function getRates(base: string) {
  base = base.toUpperCase();
  const key = 'stashd:fx:' + base;
  let c = mem[base];
  if (!c) { try { c = JSON.parse((await AsyncStorage.getItem(key)) || 'null'); } catch {} }
  if (c && Date.now() - c.t < 12 * 3600e3) return (mem[base] = c).r;
  try {
    const j = await (await fetch('https://open.er-api.com/v6/latest/' + base)).json();
    if (j?.result === 'success' && j.rates) c = { t: Date.now(), r: j.rates };
  } catch {}
  if (!c || Date.now() - c.t >= 12 * 3600e3) {
    try {
      const j = await (await fetch('https://latest.currency-api.pages.dev/v1/currencies/' + base.toLowerCase() + '.json')).json();
      const m = j?.[base.toLowerCase()];
      if (m) c = { t: Date.now(), r: Object.fromEntries(Object.entries(m).map(([k, v]) => [k.toUpperCase(), Number(v)])) };
    } catch {}
  }
  if (c) { mem[base] = c; AsyncStorage.setItem(key, JSON.stringify(c)).catch(() => {}); }
  return c?.r ?? null;
}

/** Convert an amount into `to`, or null when rates aren't available. */
export async function convert(amount: number | null, from: string | null, to: string) {
  if (amount == null || !from) return null;
  if (from === to) return amount;
  const r = await getRates(to);
  return r?.[from] ? Math.round((amount / r[from]) * 100) / 100 : null;
}
