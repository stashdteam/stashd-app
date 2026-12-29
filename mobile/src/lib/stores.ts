import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { clearWebData } from '../../modules/web-data';

/**
 * "Connect a store": some stores only show your own prices once you pick your country or sign in
 * (Shein shows US dollars by default, Temu hides prices until you sign in). The person opens the
 * store inside Stashd once; the page's cookies stay on the phone and the hidden on-phone reader
 * uses them afterwards. Stashd never sees the password.
 */
export type Store = { key: string; name: string; url: string; host: RegExp; why: string; tip: string };

export const STORES: Store[] = [
  { key: 'shein', name: 'Shein', url: 'https://m.shein.com/', host: /(^|\.)shein\.com$/i, why: 'Pick your country and currency',
    tip: 'Pick your country and currency in Shein (menu, then Ship to). No need to sign in. Then tap Done.' },
  { key: 'temu', name: 'Temu', url: 'https://www.temu.com/login.html', host: /(^|\.)temu\.com$/i, why: 'Shows prices after you sign in',
    tip: 'Sign in with your email or phone number, then tap Done. Google, Apple and Facebook sign-in don\'t work inside other apps.' },
];

/** ok: false = the check found you weren't signed in / still on US dollars. detail: e.g. 'AED'. host: the site you ended on. */
export type Conn = { at: string; name: string; url: string; ok?: boolean; detail?: string; host?: string };
type Saved = Record<string, Conn>;
const KEY = 'stashd.connectedStores';        // + '.<user id>': each Stashd account has its own list
const OWNER = 'stashd.connectedStoresOwner';  // the account the store sign-ins (web view cookies) belong to
let owner: string | null = null;
let mem: Saved | null = null;
const listeners = new Set<() => void>();

async function load(): Promise<Saved> {
  if (mem) return mem;
  if (!owner) return {};
  try { mem = JSON.parse((await AsyncStorage.getItem(KEY + '.' + owner)) || '{}'); } catch { mem = {}; }
  return mem!;
}

/**
 * Store sign-ins live in the web view's cookies, which belong to the phone, not to a Stashd account.
 * So they're wiped whenever the Stashd account changes: sign out, account deleted, or another account
 * signing in on the same phone. Called from auth.tsx.
 */
export async function setStoreOwner(uid: string) {
  const prev = await AsyncStorage.getItem(OWNER).catch(() => null);
  if (prev !== uid) {
    // Another account's sign-ins (or ones from before 1 Jan 2027, when we didn't know whose they were).
    await clearWebData();
    await AsyncStorage.multiRemove([KEY, ...(prev ? [KEY + '.' + prev] : [])]).catch(() => {});
    await AsyncStorage.setItem(OWNER, uid).catch(() => {});
  }
  if (owner !== uid) { owner = uid; mem = null; listeners.forEach((f) => f()); }
}

/** Signed out or account deleted: forget every store sign-in on this phone. */
export async function forgetStores() {
  const prev = owner || (await AsyncStorage.getItem(OWNER).catch(() => null));
  owner = null; mem = null;
  await clearWebData();
  await AsyncStorage.multiRemove([KEY, OWNER, ...(prev ? [KEY + '.' + prev] : [])]).catch(() => {});
  listeners.forEach((f) => f());
}

export const GENERIC_TIP = 'Sign in with your email or phone number, or pick your country, then tap Done. Google and Apple sign-in don\'t work inside other apps.';

export async function markConnected(key: string, name: string, url: string, extra: Partial<Conn> = {}) {
  if (!owner) return;
  const all = { ...(await load()), [key]: { at: new Date().toISOString(), name, url, ok: true, ...extra } };
  mem = all;
  await AsyncStorage.setItem(KEY + '.' + owner, JSON.stringify(all)).catch(() => {});
  listeners.forEach((f) => f());
}

export function hostOf(url?: string | null) {
  try { return new URL(String(url)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

/** The store a link belongs to (built-in list first, then any store the person added). */
export function storeFor(url: string | null | undefined, saved: Saved): Store | null {
  const h = hostOf(url);
  if (!h) return null;
  const known = STORES.find((s) => s.host.test(h));
  if (known) return known;
  const k = Object.keys(saved).find((key) => key.startsWith('site:') && (h === key.slice(5) || h.endsWith('.' + key.slice(5))));
  return k ? { key: k, name: saved[k].name, url: saved[k].url, host: /$^/, why: '', tip: GENERIC_TIP } : null;
}

/** For a connected Shein that ended on a country site (e.g. ar.shein.com), read links on that site. */
export function onMyShein(url: string, saved: Saved) {
  const c = saved.shein;
  if (!c || c.ok === false || !c.host || /^(m|www|us)\.shein\.com$/i.test(c.host)) return url;
  try {
    const u = new URL(url);
    if (!/(^|\.)shein\.com$/i.test(u.hostname) || !/-p-\d+/.test(u.pathname) || u.hostname === c.host) return url;
    u.hostname = c.host; return u.href;
  } catch { return url; }
}

/** Connected stores, kept in step across screens. */
export function useConnectedStores() {
  const [saved, setSaved] = useState<Saved>(mem || {});
  useEffect(() => {
    const f = () => load().then((s) => setSaved({ ...s }));
    f(); listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  const isConnected = useCallback((key?: string | null) => !!key && !!saved[key] && saved[key].ok !== false, [saved]);
  return { saved, isConnected };
}
