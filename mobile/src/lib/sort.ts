// Sort and filter the Stash grid: by store (brand) and by price or date.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Item } from './data';

export type Sort = 'new' | 'old' | 'low' | 'high';
export const SORTS: [Sort, string][] = [
  ['new', 'Newest first'],
  ['old', 'Oldest first'],
  ['low', 'Price: low to high'],
  ['high', 'Price: high to low'],
];
export const sortLabel = (v: Sort) => SORTS.find((x) => x[0] === v)?.[1] ?? 'Newest first';

/** The store an item is from: its brand, or the shop's web address when there's no brand. */
export function storeOf(it: Pick<Item, 'brand' | 'url'>) {
  const b = it.brand?.trim();
  if (b) return b;
  try {
    const h = it.url ? new URL(it.url).hostname.replace(/^www\d?\./, '') : '';
    return h || '';
  } catch { return ''; }
}
const key = (s: string) => s.toLocaleLowerCase();

/** Stores on this list, A to Z, with how many items each has. */
export function storesIn(items: Item[]) {
  const m = new Map<string, { name: string; n: number }>();
  for (const it of items) {
    const name = storeOf(it);
    if (!name) continue;
    const k = key(name);
    const cur = m.get(k);
    if (cur) { cur.n++; if (name !== k && cur.name === k) cur.name = name; } // prefer "Zara" over "zara"
    else m.set(k, { name, n: 1 });
  }
  return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Keep one store (store = '' keeps all) and sort. Prices compare in my currency; items with no price go last. */
export function sortAndFilter(items: Item[], store: string, sort: Sort, amount: (it: Item) => number | null) {
  const list = store ? items.filter((i) => key(storeOf(i)) === store) : [...items];
  const time = (i: Item) => Date.parse(i.created_at) || 0;
  list.sort((a, b) => {
    if (sort === 'new') return time(b) - time(a);
    if (sort === 'old') return time(a) - time(b);
    // In my currency; if today's rate isn't loaded yet, the saved price.
    const amt = (i: Item) => amount(i) ?? (i.price != null ? Number(i.price) : null);
    const x = amt(a), y = amt(b);
    if (x == null && y == null) return time(b) - time(a);
    if (x == null) return 1;
    if (y == null) return -1;
    return sort === 'low' ? x - y : y - x;
  });
  return list;
}

const SORT_KEY = 'stashd.sort';
export async function savedSort(): Promise<Sort> {
  try {
    const v = await AsyncStorage.getItem(SORT_KEY);
    return SORTS.some((x) => x[0] === v) ? (v as Sort) : 'new';
  } catch { return 'new'; }
}
export const rememberSort = (v: Sort) => { AsyncStorage.setItem(SORT_KEY, v).catch(() => {}); };
