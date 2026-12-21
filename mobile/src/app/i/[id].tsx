import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { BackBar } from '@/components/back-bar';
import { Empty } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import type { Item } from '@/lib/data';
import { rememberItem } from '@/lib/social';
import { supabase } from '@/lib/supabase';

/** A shared item link (…?i=<item>&k=<key>): my own items open the full item screen, anyone else's the read-only view. */
export default function ItemLink() {
  const t = useTheme();
  const { id, k } = useLocalSearchParams<{ id: string; k?: string }>();
  const { session, loading } = useAuth();
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (loading) return;
    (async () => {
      const me = session?.user.id;
      if (me) {
        // Can I edit it (mine, or a board where I can add)? Then open the full item screen.
        const own = await supabase.from('items').select('id, user_id, board_id').eq('id', id).maybeSingle();
        if (own.data) {
          const role = own.data.user_id === me ? 'owner' : (await supabase.rpc('board_role', { bid: own.data.board_id })).data;
          if (role === 'owner' || role === 'editor') return router.replace({ pathname: '/item/[id]', params: { id } });
        }
      }
      const r = await supabase.rpc('shared_item', { iid: id, k: k || null });
      const it = (r.data as { item?: Item } | null)?.item;
      if (r.error || !it) return setGone(true);
      rememberItem({ ...it, share_token: k || null } as Item);
      router.replace({ pathname: '/look/[id]', params: { id } });
    })();
  }, [id, k, loading, session?.user.id]);

  return (
    <BackBar>
      {gone
        ? <Empty title="This link doesn't work anymore" text="The owner may have stopped sharing it. Ask them for a new link." />
        : <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />}
    </BackBar>
  );
}
