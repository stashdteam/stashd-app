import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { ItemCard } from '@/components/item-card';
import { BackBar } from '@/components/back-bar';
import { Empty } from '@/components/screen';
import { SafetyMenu } from '@/components/safety-menu';
import { SortFilter } from '@/components/sort-filter';
import { plural } from '@/components/social-ui';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useHomeAmount, type Item } from '@/lib/data';
import { boardLink, isSaved, openSharedBoard, rememberItem, setSaved, shareLink, type SharedBoard } from '@/lib/social';
import { blockMap } from '@/lib/safety';
import { rememberSort, savedSort, sortAndFilter, storesIn, type Sort } from '@/lib/sort';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

/** Someone's board (public, or private opened with its link key): Save, Share, owner, items. */
export default function BoardPage() {
  const t = useTheme();
  const homeAmt = useHomeAmount();
  const { id, k } = useLocalSearchParams<{ id: string; k?: string }>();
  const { session } = useAuth();
  const me = session?.user.id;
  const [d, setD] = useState<SharedBoard | null | undefined>(undefined);
  const [saves, setSaves] = useState(0);
  const [saved, setSavedState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [store, setStore] = useState('');
  useEffect(() => { savedSort().then(setSort); }, []);

  useEffect(() => {
    (async () => {
      const r = await openSharedBoard(id, k);
      if (r && me && r.board.user_id !== me && (await blockMap()).has(r.board.user_id)) return setD(null);
      setD(r);
      if (!r) return;
      if (r.board.visibility === 'public') {
        const sc = await supabase.from('boards').select('save_count').eq('id', id).maybeSingle();
        setSaves(sc.data?.save_count || 0);
      }
      if (me && r.board.user_id !== me) setSavedState(await isSaved(me, id));
    })();
  }, [id, k, me]);

  if (d === undefined) return <BackBar><ActivityIndicator style={{ marginTop: 48 }} color={t.accent} /></BackBar>;
  if (!d) return <BackBar><Empty title="Board not available" text="It's private or no longer shared. Ask the owner to add you, or to switch on link sharing." /></BackBar>;

  const b = d.board;
  const pub = b.visibility === 'public';
  const canSave = pub && !!me && b.user_id !== me;
  const stores = storesIn(d.items);
  const storeName = stores.find((x) => x.id === store)?.name;
  const shown = sortAndFilter(d.items, storeName ? store : '', sort, homeAmt);

  async function toggleSave() {
    if (!me) return;
    setBusy(true); setErr('');
    const e = await setSaved(me, id, !saved);
    setBusy(false);
    if (e) return setErr(friendly(e));
    setSaves((n) => Math.max(0, n + (saved ? -1 : 1)));
    setSavedState(!saved);
  }

  const header = (
    <View style={s.head}>
      <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>{b.name}</Text>
      <Text style={[s.meta, { color: t.muted }]}>
        {d.owner?.username ? (
          <Text accessibilityRole="link" style={{ color: t.accent }} onPress={() => router.push({ pathname: '/u/[username]', params: { username: d.owner!.username! } })}>
            @{d.owner.username}
          </Text>
        ) : d.owner?.name || ''}
        {' · '}{plural(d.items.length, 'item')}{pub ? ' · ' + plural(saves, 'save') : ' · Secret, link only'}
      </Text>
      <View style={s.actions}>
        {canSave ? <View style={{ flex: 1 }}><Button title={saved ? 'Saved' : 'Save'} quiet={saved} busy={busy} onPress={toggleSave} /></View> : null}
        <View style={{ flex: 1 }}><Button quiet title="Share" onPress={() => shareLink(boardLink(b), `${b.name} on Stashd`)} /></View>
      </View>
      {err ? <Text style={s.err}>{err}</Text> : null}
      {d.items.length > 1 ? (
        <View style={{ marginTop: 14 }}>
          <SortFilter sort={sort} onSort={(v) => { setSort(v); rememberSort(v); }} store={store} onStore={setStore} stores={stores} />
          {storeName ? <Text style={[s.meta, { color: t.muted }]}>{plural(shown.length, 'item')} from {storeName}</Text> : null}
        </View>
      ) : null}
    </View>
  );

  const menu = <SafetyMenu kind="board" targetId={b.id} owner={d.owner ? { id: b.user_id, username: d.owner.username } : { id: b.user_id }}
    onBlocked={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
  return (
    <BackBar right={menu}>
      <FlatList
        data={shown}
        keyExtractor={(i) => i.id}
        numColumns={2}
        columnWrapperStyle={s.row}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 48 }}
        ListEmptyComponent={<Empty title="Nothing here yet" text="This board is empty for now." />}
        renderItem={({ item }) => <ItemCard it={item} home={homeAmt(item)} onOpen={openLook} />}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
      />
    </BackBar>
  );
}

/** Same function for every card, so unchanged cards don't redraw. */
function openLook(item: Item) { rememberItem(item); router.push({ pathname: '/look/[id]', params: { id: item.id } }); }

const s = StyleSheet.create({
  head: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12 },
  h: { fontFamily: Fonts.serif, fontSize: 30 },
  meta: { fontSize: 14, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  row: { gap: 2 },
  err: { color: '#B3261E', marginTop: 8 },
});
