import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty, Screen } from '@/components/screen';
import { Avatar } from '@/components/social-ui';
import { Button, Tabs2 } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { friendly } from '@/lib/validate';
import { money } from '@/lib/data';
import { isSocial, type Note, type PriceKind } from '@/lib/notifications';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { ago, changeText } from '@/lib/refresh';
import { supabase } from '@/lib/supabase';

type Tab = 'prices' | 'activity';

/**
 * Notifications (bell on Stash), in two tabs:
 * Prices & stock (found by the hourly check) and Activity (follows, saves of my boards, boards shared with me).
 */
export default function NotificationsScreen() {
  const t = useTheme();
  const [list, setList] = useState<Note[] | null>(null);
  const [tab, setTab] = useState<Tab>('prices');
  const [err, setErr] = useState('');
  const [push, setPush] = useState<PushState>('unsupported');
  useEffect(() => { pushState().then(setPush); }, []);

  useEffect(() => {
    (async () => {
      let r = await supabase.from('notifications').select('*, actor:profiles!notifications_actor_id_fkey(username, name)')
        .order('created_at', { ascending: false }).limit(80);
      // Database step 015 not run yet: price notifications only.
      if (r.error) r = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
      if (r.error) { setErr(friendly(r.error)); setList([]); return; }
      const rows = r.data as Note[];
      setList(rows);
      // Open the tab with news in it.
      const newPrice = rows.some((n) => !n.read_at && !isSocial(n)), newSocial = rows.some((n) => !n.read_at && isSocial(n));
      if (newSocial && !newPrice) setTab('activity');
      // Opening the list marks everything as read (the dots stay until you leave).
      if (rows.some((n) => !n.read_at)) {
        await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
      }
    })();
  }, []);

  const prices = useMemo(() => (list || []).filter((n) => !isSocial(n)), [list]);
  const activity = useMemo(() => (list || []).filter(isSocial), [list]);
  const unread = (l: Note[]) => l.filter((n) => !n.read_at).length;
  const label = (name: string, l: Note[]) => (unread(l) ? `${name} · ${unread(l)}` : name);
  const shown = tab === 'prices' ? prices : activity;

  const back = (
    <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8} style={s.close}>
      <Text style={[s.closeText, { color: t.text }]}>Done</Text>
    </Pressable>
  );

  return (
    <Screen title="Notifications" scroll={false} right={back}>
      {list == null ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(n) => n.id}
          contentContainerStyle={s.list}
          ListHeaderComponent={
            <>
              <View style={s.tabs}>
                <Tabs2<Tab> value={tab} onChange={setTab} options={[['prices', label('Prices & stock', prices)], ['activity', label('Activity', activity)]]} />
              </View>
              {err ? <Text style={s.err}>{err}</Text> : null}
              {push === 'off' ? (
                <View style={[s.ask, { backgroundColor: t.surface, borderColor: t.line }]}>
                  <Text style={[s.title, { color: t.text }]}>Get these on your lock screen</Text>
                  <Text style={[s.line, { color: t.muted }]}>
                    {tab === 'prices'
                      ? 'We\'ll tell you when something you stashed drops in price or is back in stock.'
                      : 'We\'ll tell you when someone follows you, saves your board or shares a board with you.'}
                  </Text>
                  <Button title="Turn on notifications" onPress={async () => setPush(await enablePush(true))} />
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={
            tab === 'prices'
              ? <Empty title="All quiet" text="We check your stash every few hours. Price drops and restocks show up here." />
              : <Empty title="Nothing yet" text="New followers, saves of your boards and boards shared with you show up here." />
          }
          renderItem={({ item: n }) => (isSocial(n) ? <SocialRow n={n} /> : <PriceRow n={n} />)}
        />
      )}
    </Screen>
  );
}

function Dot({ on }: { on: boolean }) {
  const t = useTheme();
  return on ? <View style={[s.dot, { backgroundColor: t.accent }]} accessibilityLabel="New" /> : <View style={s.dot} />;
}

function PriceRow({ n }: { n: Note }) {
  const t = useTheme();
  const m = (v?: number) => money(v, n.currency);
  const line = changeText({ kind: n.kind as PriceKind, old_price: n.old_price ?? undefined, new_price: n.new_price ?? undefined }, m);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!n.item_id}
      onPress={() => n.item_id && router.push({ pathname: '/item/[id]', params: { id: n.item_id } })}
      style={[s.row, { borderBottomColor: t.line }]}>
      <Dot on={!n.read_at} />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, { color: t.text }]} numberOfLines={2}>{n.title || 'An item in your stash'}</Text>
        <Text style={[s.line, { color: n.kind === 'price_drop' || n.kind === 'back_in_stock' ? t.accent : t.text }]}>{line}</Text>
        <Text style={[s.when, { color: t.muted }]}>{ago(n.created_at)}</Text>
      </View>
    </Pressable>
  );
}

function SocialRow({ n }: { n: Note }) {
  const t = useTheme();
  const who = n.actor?.username ? '@' + n.actor.username : n.actor?.name || 'Someone';
  const board = n.title || 'a board';
  const [before, after] =
    n.kind === 'follow' ? ['', ' started following you']
    : n.kind === 'board_save' ? ['', ` saved your board ${board}`]
    : ['', ` is now sharing ${board} with you`];
  const sub = n.kind === 'board_invite' ? (n.role === 'editor' ? 'You can add items' : 'View only') : '';

  function open() {
    if (n.kind === 'follow') { if (n.actor?.username) router.push({ pathname: '/u/[username]', params: { username: n.actor.username } }); return; }
    if (n.board_id) router.navigate({ pathname: '/', params: { board: n.board_id } });
  }

  return (
    <Pressable accessibilityRole="button" onPress={open} style={[s.row, { borderBottomColor: t.line }]}>
      <Dot on={!n.read_at} />
      <Avatar p={n.actor} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={[s.social, { color: t.text }]}>
          {before}<Text style={s.who}>{who}</Text>{after}
        </Text>
        {sub ? <Text style={[s.line, { color: t.muted }]}>{sub}</Text> : null}
        <Text style={[s.when, { color: t.muted }]}>{ago(n.created_at)}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: { paddingBottom: 48 },
  tabs: { paddingHorizontal: 18, paddingTop: 4 },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10 },
  closeText: { fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 44 },
  dot: { width: 8, height: 8, marginTop: 7 },
  title: { fontFamily: Fonts.serif, fontSize: 17 },
  social: { fontSize: 15, lineHeight: 21 },
  who: { fontWeight: '700' },
  line: { fontSize: 14, marginTop: 3 },
  when: { fontSize: 12, marginTop: 4 },
  err: { color: '#B3261E', padding: 18 },
  ask: { margin: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
});
