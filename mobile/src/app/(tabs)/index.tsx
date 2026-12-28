import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BudgetCard } from '@/components/budget';
import { Chips } from '@/components/chips';
import { Icon } from '@/components/icon';
import { ItemCard } from '@/components/item-card';
import { Empty, Screen } from '@/components/screen';
import { SortFilter } from '@/components/sort-filter';
import { Button, Tabs2 } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { money, useHomeAmount, useStash, type Item } from '@/lib/data';
import { useUnread } from '@/lib/notifications';
import { boardLink, rememberItem, shareLink } from '@/lib/social';
import { rememberSort, savedSort, sortAndFilter, storesIn, type Sort } from '@/lib/sort';
import { supabase } from '@/lib/supabase';
import { budgetNumbers, stashSummary } from '@/lib/totals';
import { friendly } from '@/lib/validate';

type Tab = 'tobuy' | 'bought';
const NEW_BOARD = '__new__';

export default function StashScreen() {
  const { session, loading: authLoading } = useAuth();
  if (authLoading) return <Screen>{null}</Screen>;
  if (!session) {
    return (
      <Screen>
        <Empty title="Like it. Stash it. Buy it." text="Sign in to save products from any ad or store, and see what's left to spend." />
        <View style={{ marginTop: 24 }}>
          <Button title="Sign in or create account" onPress={() => router.navigate('/profile')} />
        </View>
      </Screen>
    );
  }
  return <MyStash />;
}

function MyStash() {
  const t = useTheme();
  const cur = useCurrency();
  const homeAmt = useHomeAmount();
  const { session } = useAuth();
  const { boards, items, shared, sharedItems, loading, error, reload } = useStash();
  const params = useLocalSearchParams<{ board?: string }>();
  const unread = useUnread();
  const [board, setBoard] = useState('all');
  const [tab, setTab] = useState<Tab>('tobuy');
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState<Sort>('new');
  const [store, setStore] = useState('');
  useEffect(() => { savedSort().then(setSort); }, []);

  // Opened from a board on the Profile tab.
  useEffect(() => { if (params.board) { setBoard(params.board); router.setParams({ board: undefined }); } }, [params.board]);
  const current = boards.find((b) => b.id === board);
  const sharedB = shared.find((b) => b.id === board);
  // The selected board was deleted (or I left it): go back to All.
  useEffect(() => { if (!loading && board !== 'all' && !current && !sharedB) setBoard('all'); }, [loading, board, current, sharedB]);
  // All = my own stash only; boards shared with me show their own items and don't count in my totals.
  const inBoard = useMemo(() => {
    if (sharedB) return sharedItems.filter((i) => i.board_id === board);
    const own = new Set(boards.map((b) => b.id));
    const mine = items.filter((i) => !i.board_id || own.has(i.board_id));
    return board === 'all' ? mine : mine.filter((i) => i.board_id === board);
  }, [items, sharedItems, boards, board, sharedB]);
  // Kept between redraws, so sorting only runs again when the items, tab, store or sort change.
  const toBuy = useMemo(() => inBoard.filter((i) => !i.bought), [inBoard]);
  const bought = useMemo(() => inBoard.filter((i) => i.bought), [inBoard]);
  const tabItems = tab === 'tobuy' ? toBuy : bought;
  const viewOnly = sharedB?.role === 'viewer';
  // One tap handler for every card (so cards that didn't change don't redraw).
  const openItem = useCallback((item: Item) => {
    // View-only shared boards open the read-only view.
    if (viewOnly) { rememberItem(item); router.push({ pathname: '/look/[id]', params: { id: item.id } }); }
    else router.push({ pathname: '/item/[id]', params: { id: item.id } });
  }, [viewOnly]);
  const renderItem = useCallback(({ item }: { item: Item }) => <ItemCard it={item} home={homeAmt(item)} onOpen={openItem} />, [homeAmt, openItem]);
  // Store list comes from the whole board (both tabs), so switching tabs keeps the same choice.
  const stores = useMemo(() => storesIn(inBoard), [inBoard]);
  // The chosen store isn't on this board anymore: show all.
  useEffect(() => { if (store && !loading && !stores.some((x) => x.id === store)) setStore(''); }, [store, stores, loading]);
  const shown = useMemo(() => sortAndFilter(tabItems, store, sort, homeAmt), [tabItems, store, sort, homeAmt]);
  const storeName = stores.find((x) => x.id === store)?.name;

  // Summary row + budget card: same rules as the website (src/lib/totals.ts).
  const summary = stashSummary({ tab, tabItems, board, ownBoards: boards, sharedBoard: !!sharedB, cur, homeAmt });
  const { spent, planned } = budgetNumbers(inBoard, Number(current?.budget ?? 0), homeAmt);
  const hasAmount = current?.budget != null && String(current.budget) !== '';
  const showBudget = summary.budgetCard && hasAmount;
  const addBudget = summary.budgetCard && !hasAmount;

  function leave() {
    if (!sharedB || !session) return;
    Alert.alert(`Leave “${sharedB.name}”?`, 'It disappears from your stash. The owner can invite you again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => {
        const r = await supabase.from('board_members').delete().eq('board_id', sharedB.id).eq('user_id', session.user.id);
        if (r.error) Alert.alert('Couldn\'t leave', friendly(r.error)); else { setBoard('all'); reload(); }
      } },
    ]);
  }

  const header = (
    <View>
      <View style={s.chips}>
        <Chips
          label="Boards"
          value={board}
          onChange={(v) => (v === NEW_BOARD ? router.push('/board-edit') : setBoard(v))}
          items={[
            { id: 'all', label: 'All' },
            ...boards.map((b) => ({ id: b.id, label: b.name })),
            ...shared.map((b) => ({ id: b.id, label: b.name, dashed: true })),
            { id: NEW_BOARD, label: '+ Board', dashed: true },
          ]}
        />
      </View>
      {current ? (
        <View style={s.boardHead}>
          <View style={s.nameRow}>
            <Text numberOfLines={1} style={[s.boardNameIn, { color: t.text }]}>{current.name}</Text>
            {current.visibility !== 'public' ? <Icon name="lock" size={16} color={t.muted} /> : null}
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/board-share', params: { id: current.id } })} style={s.editBtn} hitSlop={6}>
            <Text style={[s.editText, { color: t.accent }]}>Share</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/board-edit', params: { id: current.id } })} style={s.editBtn} hitSlop={6}>
            <Text style={[s.editText, { color: t.accent }]}>Edit</Text>
          </Pressable>
        </View>
      ) : null}
      {sharedB ? (
        <View style={s.boardHead}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[s.boardName, { color: t.text }]}>{sharedB.name}</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {sharedB.owner ? '@' + sharedB.owner + ' · ' : ''}{sharedB.role === 'editor' ? 'You can add' : 'View only'} · not in your totals
            </Text>
          </View>
          {sharedB.visibility === 'public' ? (
            <Pressable accessibilityRole="button" onPress={() => shareLink(boardLink(sharedB), `${sharedB.name} on Stashd`)} style={s.editBtn} hitSlop={6}>
              <Text style={[s.editText, { color: t.accent }]}>Share</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={leave} style={s.editBtn} hitSlop={6}>
            <Text style={[s.editText, { color: t.accent }]}>Leave</Text>
          </Pressable>
        </View>
      ) : null}
      {showBudget ? (
        <Pressable accessibilityRole="button" accessibilityHint="Edit budget" onPress={() => router.push({ pathname: '/board-edit', params: { id: current!.id } })}>
          <BudgetCard budget={Number(current!.budget)} spent={spent} planned={planned} cur={cur} />
        </Pressable>
      ) : addBudget ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/board-edit', params: { id: current!.id } })} style={[s.addBudget, { borderColor: t.line }]}>
          <Text style={[s.editText, { color: t.accent }]}>+ Add a budget</Text>
        </Pressable>
      ) : null}
      <Tabs2<Tab>
        value={tab}
        onChange={setTab}
        options={[['tobuy', `To buy · ${toBuy.length}`], ['bought', `Bought · ${bought.length}`]]}
      />
      {summary.show ? (
        <View style={[s.total, { borderBottomColor: t.line }]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.totalLabel, { color: t.muted }]}>{summary.label}</Text>
            {summary.notes.length ? <Text style={[s.totalNote, { color: t.muted }]}>{summary.notes.join(' · ')}</Text> : null}
          </View>
          <Text style={[s.totalValue, { color: t.text }]}>{money(summary.sum, cur, true)}</Text>
        </View>
      ) : null}
      {inBoard.length > 1 ? (
        <SortFilter sort={sort} onSort={(v) => { setSort(v); rememberSort(v); }} store={store} onStore={setStore} stores={stores} />
      ) : null}
      {storeName ? (
        <View style={s.filterNote}>
          <Text style={[s.filterText, { color: t.muted }]} accessibilityLiveRegion="polite">
            {shown.length} of {tabItems.length} from {storeName}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear store filter" onPress={() => setStore('')} style={s.editBtn} hitSlop={6}>
            <Text style={[s.editText, { color: t.accent }]}>Clear</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text style={s.err}>{error}</Text> : null}
    </View>
  );

  const bell = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'}
      onPress={() => router.push('/notifications')}
      hitSlop={6}
      style={s.bell}>
      <Icon name="bell" size={22} color={t.text} />
      {unread ? <View style={[s.badge, { backgroundColor: t.accent }]}><Text style={s.badgeText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
    </Pressable>
  );

  return (
    <Screen scroll={false} right={bell}>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(i) => i.id}
          numColumns={2}
          columnWrapperStyle={s.row}
          ListHeaderComponent={header}
          ListHeaderComponentStyle={s.head}
          contentContainerStyle={s.list}
          contentInsetAdjustmentBehavior="automatic"
          renderItem={renderItem}
          // Draw only what's near the screen: fewer photos in memory, quicker tab switches.
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            storeName ? (
              <Empty title={`Nothing from ${storeName} here`} text={tab === 'tobuy' ? 'Try the Bought tab, or clear the store filter.' : 'Try the To buy tab, or clear the store filter.'} />
            ) : <Empty
              title={tab === 'tobuy' ? 'Your stash is empty' : 'Nothing bought yet'}
              text={tab === 'tobuy' ? 'Spot something you like? Tap Add and paste the link.' : 'Items you mark as bought land here.'}
            />
          }
          refreshControl={
            <RefreshControl refreshing={refreshing} tintColor={t.accent} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />
          }
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  bell: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  list: { paddingBottom: 110 },
  head: { paddingHorizontal: 18 },
  chips: { paddingTop: 12, paddingBottom: 6 },
  row: { gap: 2 },
  boardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingTop: 10 },
  nameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  boardNameIn: { fontFamily: Fonts.serif, fontSize: 26, flexShrink: 1 },
  boardName: { fontFamily: Fonts.serif, fontSize: 26, flex: 1 },
  editBtn: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 12, marginTop: -8, marginBottom: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  totalLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
  totalValue: { fontSize: 17, fontWeight: '700' },
  totalNote: { fontSize: 13, marginTop: 4 },
  addBudget: { minHeight: 44, justifyContent: 'center', paddingVertical: 12, marginBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  err: { color: '#B3261E', fontSize: 14, paddingVertical: 10 },
  filterNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  filterText: { fontSize: 13, flex: 1 },
});
