import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * "Connect a store": some stores only show your own prices once you pick your country or sign in
 * (Shein shows US dollars by default, Temu hides prices until you sign in). The person opens the
 * store inside Stashd once; the page's cookies stay on the phone and the hidden on-phone reader
 * uses them afterwards. Stashd never sees the password.
 */
export type Store = { key: string; name: string; url: string; host: RegExp; why: string };

export const STORES: Store[] = [
  { key: 'shein', name: 'Shein', url: 'https://m.shein.com/', host: /(^|\.)shein\.com$/i, why: 'Pick your country and currency' },
  { key: 'temu', name: 'Temu', url: 'https://www.temu.com/', host: /(^|\.)temu\.com$/i, why: 'Shows prices after you sign in' },
];

type Saved = Record<string, { at: string; name: string; url: string }>;
const KEY = 'stashd.connectedStores';
let mem: Saved | null = null;
const listeners = new Set<() => void>();

async function load(): Promise<Saved> {
  if (mem) return mem;
  try { mem = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}'); } catch { mem = {}; }
  return mem!;
}

export async function markConnected(key: string, name: string, url: string) {
  const all = { ...(await load()), [key]: { at: new Date().toISOString(), name, url } };
  mem = all;
  await AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => {});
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
  return k ? { key: k, name: saved[k].name, url: saved[k].url, host: /$^/, why: '' } : null;
}

/** Connected stores, kept in step across screens. */
export function useConnectedStores() {
  const [saved, setSaved] = useState<Saved>(mem || {});
  useEffect(() => {
    const f = () => load().then((s) => setSaved({ ...s }));
    f(); listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  const isConnected = useCallback((key?: string | null) => !!key && !!saved[key], [saved]);
  return { saved, isConnected };
}
