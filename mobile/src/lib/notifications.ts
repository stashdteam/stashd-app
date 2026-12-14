import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from './auth';
import { supabase } from './supabase';

export type Note = {
  id: string; item_id: string | null; kind: 'price_drop' | 'price_up' | 'back_in_stock' | 'sold_out';
  old_price: number | null; new_price: number | null; currency: string | null; title: string | null;
  created_at: string; read_at: string | null;
};

/** Number of unread notifications; re-counted whenever the screen comes into view. */
export function useUnread() {
  const { session } = useAuth();
  const [n, setN] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!session) { setN(0); return; }
    let live = true;
    supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      .then((r) => { if (live && !r.error) setN(r.count || 0); });
    return () => { live = false; };
  }, [session]));
  return n;
}
