import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty, Screen } from '@/components/screen';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { friendly } from '@/lib/validate';
import { money } from '@/lib/data';
import type { Note } from '@/lib/notifications';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { ago, changeText } from '@/lib/refresh';
import { supabase } from '@/lib/supabase';

/** Notifications list (bell on Stash): price drops/rises and stock changes found by the hourly check, newest first. */
export default function NotificationsScreen() {
  const t = useTheme();
  const [list, setList] = useState<Note[] | null>(null);
  const [err, setErr] = useState('');
  const [push, setPush] = useState<PushState>('unsupported');
  useEffect(() => { pushState().then(setPush); }, []);

  useEffect(() => {
    (async () => {
      const r = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
      if (r.error) { setErr(friendly(r.error)); setList([]); return; }
      setList(r.data as Note[]);
      // Opening the list marks everything as read (the dots stay until you leave).
      if ((r.data as Note[]).some((n) => !n.read_at)) {
        await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
      }
    })();
  }, []);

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
          data={list}
          keyExtractor={(n) => n.id}
          contentContainerStyle={s.list}
          ListHeaderComponent={
            <>
              {err ? <Text style={s.err}>{err}</Text> : null}
              {push === 'off' ? (
                <View style={[s.ask, { backgroundColor: t.surface, borderColor: t.line }]}>
                  <Text style={[s.title, { color: t.text }]}>Get these on your lock screen</Text>
                  <Text style={[s.line, { color: t.muted }]}>We'll tell you when something you stashed drops in price or is back in stock.</Text>
                  <Button title="Turn on notifications" onPress={async () => setPush(await enablePush(true))} />
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={<Empty title="All quiet" text="We check your stash every few hours. Price drops and restocks show up here." />}
          renderItem={({ item: n }) => {
            const m = (v?: number) => money(v, n.currency);
            const line = changeText({ kind: n.kind, old_price: n.old_price ?? undefined, new_price: n.new_price ?? undefined }, m);
            return (
              <Pressable
                accessibilityRole="button"
                disabled={!n.item_id}
                onPress={() => n.item_id && router.push({ pathname: '/item/[id]', params: { id: n.item_id } })}
                style={[s.row, { borderBottomColor: t.line }]}>
                {!n.read_at ? <View style={[s.dot, { backgroundColor: t.accent }]} accessibilityLabel="New" /> : <View style={s.dot} />}
                <View style={{ flex: 1 }}>
                  <Text style={[s.title, { color: t.text }]} numberOfLines={2}>{n.title || 'An item in your stash'}</Text>
                  <Text style={[s.line, { color: n.kind === 'price_drop' || n.kind === 'back_in_stock' ? t.accent : t.text }]}>{line}</Text>
                  <Text style={[s.when, { color: t.muted }]}>{ago(n.created_at)}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  list: { paddingBottom: 48 },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10 },
  closeText: { fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 44 },
  dot: { width: 8, height: 8, marginTop: 7 },
  title: { fontFamily: Fonts.serif, fontSize: 17 },
  line: { fontSize: 14, marginTop: 3 },
  when: { fontSize: 12, marginTop: 4 },
  err: { color: '#B3261E', padding: 18 },
  ask: { margin: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
});
