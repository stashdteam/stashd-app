import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BudgetCard } from '@/components/budget';
import { Chips } from '@/components/chips';
import { ItemCard } from '@/components/item-card';
import { Empty, Screen } from '@/components/screen';
import { Button, Tabs2 } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { money, useHomeAmount, useStash } from '@/lib/data';

type Tab = 'tobuy' | 'bought';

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
  const { boards, items, loading, error, reload } = useStash();
  const [board, setBoard] = useState('all');
  const [tab, setTab] = useState<Tab>('tobuy');
  const [refreshing, setRefreshing] = useState(false);

  const current = boards.find((b) => b.id === board);
  const inBoard = useMemo(() => (board === 'all' ? items : items.filter((i) => i.board_id === board)), [items, board]);
  const toBuy = inBoard.filter((i) => !i.bought);
  const bought = inBoard.filter((i) => i.bought);
  const shown = tab === 'tobuy' ? toBuy : bought;

  // Totals count an item only if it and its board are "in my budget".
  const boardIn = (id: string | null) => !id || boards.find((b) => b.id === id)?.in_budget !== false;
  const counted = (list: typeof items) => list.filter((i) => i.in_budget !== false && boardIn(i.board_id));
  const sum = (list: typeof items) => counted(list).reduce((a, i) => a + (homeAmt(i) ?? 0), 0);
  const planned = sum(toBuy);
  const spent = sum(bought);
  const showBudget = current && current.in_budget && current.budget != null && Number(current.budget) > 0;

  const header = (
    <View>
      <View style={s.chips}>
        <Chips
          label="Boards"
          value={board}
          onChange={setBoard}
          items={[{ id: 'all', label: 'All' }, ...boards.map((b) => ({ id: b.id, label: b.name }))]}
        />
      </View>
      {showBudget ? <BudgetCard budget={Number(current!.budget)} spent={spent} planned={planned} cur={cur} /> : null}
      <Tabs2<Tab>
        value={tab}
        onChange={setTab}
        options={[['tobuy', `To buy · ${toBuy.length}`], ['bought', `Bought · ${bought.length}`]]}
      />
      {!showBudget && (!current || current.in_budget) ? (
        <View style={[s.total, { borderBottomColor: t.line }]}>
          <Text style={[s.totalLabel, { color: t.muted }]}>{tab === 'tobuy' ? 'Left to spend' : 'Spent'}</Text>
          <Text style={[s.totalValue, { color: t.text }]}>{money(tab === 'tobuy' ? planned : spent, cur, true)}</Text>
        </View>
      ) : null}
      {error ? <Text style={s.err}>{error}</Text> : null}
    </View>
  );

  return (
    <Screen scroll={false}>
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
          renderItem={({ item }) => <ItemCard it={item} onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })} />}
          ListEmptyComponent={
            <Empty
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
  list: { paddingBottom: 48 },
  head: { paddingHorizontal: 18 },
  chips: { paddingTop: 12, paddingBottom: 6 },
  row: { gap: 2 },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 12, marginTop: -8, marginBottom: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  totalLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
  totalValue: { fontSize: 17, fontWeight: '700' },
  err: { color: '#B3261E', fontSize: 14, paddingVertical: 10 },
});
