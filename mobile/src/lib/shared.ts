import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ReadResult } from '@/lib/reader';
import { supabase } from '@/lib/supabase';

/**
 * Shared price updates (supabase/017_shared_prices.sql): when this phone reads a product page, the price
 * also updates everyone else who saved the same product (same link, same currency), with their alerts.
 * self = also update my own items (the check when the app opens). Returns how many items changed; 0 if
 * 017 isn't run yet or nothing changed. Never throws.
 */
export async function sharePrice(url: string | null | undefined, r: Pick<ReadResult, 'price' | 'was_price' | 'currency' | 'sold_out'> | null, self = false) {
  if (!url || !r || r.price == null || !r.currency) return 0;
  try {
    const { data, error } = await supabase.rpc('share_price', {
      p_url: url, p_price: r.price, p_was: r.was_price ?? null, p_currency: r.currency,
      p_sold_out: typeof r.sold_out === 'boolean' ? r.sold_out : null, p_self: self,
    });
    return error ? 0 : Number(data) || 0;
  } catch { return 0; }
}

const LAST = 'stashd.openCheck';
/** The check when the app opens runs at most every 4 hours. */
export async function openCheckDue() {
  const t = Number(await AsyncStorage.getItem(LAST).catch(() => null)) || 0;
  return Date.now() - t > 4 * 3600e3;
}
export const openCheckDone = () => AsyncStorage.setItem(LAST, String(Date.now())).catch(() => {});
