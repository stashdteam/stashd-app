import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { usePageReader } from '@/components/page-reader';
import { useAuth } from '@/lib/auth';
import { pricesByLocation } from '@/lib/reader';
import { openCheckDone, openCheckDue, sharePrice } from '@/lib/shared';
import { supabase } from '@/lib/supabase';

/**
 * "Check when you open Stashd": stores like Zara, H&M and Shein block Stashd's server, so the hourly check
 * can't see their prices. When the app opens (at most every 4 hours), the phone quietly re-reads up to
 * 5 of my items from those stores that weren't checked for 20 hours, and saves them through share_price()
 * (which also updates others who saved the same product and makes the alerts).
 */
export function OpenCheck() {
  const { session } = useAuth();
  const read = usePageReader();
  const running = useRef(false);
  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    async function run() {
      if (running.current || !(await openCheckDue())) return;
      running.current = true;
      try {
        const cutoff = new Date(Date.now() - 20 * 3600e3).toISOString();
        const { data } = await supabase.from('items').select('id, url, currency, last_checked_at, check_status')
          .eq('user_id', uid).eq('bought', false).not('url', 'is', null).not('price', 'is', null)
          .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
          .order('last_checked_at', { ascending: true, nullsFirst: true }).limit(40);
        const todo = (data || []).filter((it) => it.check_status === 'blocked' || it.check_status === 'other_currency' || (it.check_status !== 'ok' && pricesByLocation(it.url))).slice(0, 5);
        let stopped = false;
        for (const it of todo) {
          // Give the app a moment first, so opening it stays quick.
          await new Promise((res) => setTimeout(res, 2500));
          if (AppState.currentState !== 'active') { stopped = true; break; }
          const slow = pricesByLocation(it.url);
          const r = await read(it.url, slow ? 30000 : 20000, slow);
          // The person started reading a link, or left the app: stop for now and try again next time.
          if (r.error === 'replaced' || r.error === 'background') { stopped = true; break; }
          if (r.ok && r.price != null && (!r.currency || !it.currency || r.currency === it.currency)) {
            await sharePrice(it.url, { ...r, currency: r.currency || it.currency }, true);
          }
        }
        if (!stopped) await openCheckDone();
      } catch {
        // A failed check must never disturb the app; it runs again next time.
      } finally { running.current = false; }
    }
    const t = setTimeout(run, 4000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setTimeout(run, 4000); });
    return () => { clearTimeout(t); sub.remove(); };
  }, [uid, read]);
  return null;
}
