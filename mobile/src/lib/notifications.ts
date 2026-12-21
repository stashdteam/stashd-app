import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from './auth';
import { supabase } from './supabase';

export type PriceKind = 'price_drop' | 'price_up' | 'back_in_stock' | 'sold_out';
export type SocialKind = 'follow' | 'board_save' | 'board_invite';
export type Note = {
  id: string; item_id: string | null; kind: PriceKind | SocialKind;
  old_price: number | null; new_price: number | null; currency: string | null; title: string | null;
  created_at: string; read_at: string | null;
  // Social notifications (supabase/015_social_notifications.sql)
  actor_id?: string | null; board_id?: string | null; role?: string | null;
  actor?: { username: string | null; name: string | null } | null;
};
export const SOCIAL: SocialKind[] = ['follow', 'board_save', 'board_invite'];
export const isSocial = (n: Note) => (SOCIAL as string[]).includes(n.kind);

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
