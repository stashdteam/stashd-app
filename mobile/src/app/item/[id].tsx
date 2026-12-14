import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { money, percentOff, type Board, type Item } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

/** Item screen: photos, price, size, note, board, sold-out switch, Mark as bought, Open store page. */
export default function ItemScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const [it, setIt] = useState<Item | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [size, setSize] = useState('');
  const [note, setNote] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const [i, b] = await Promise.all([
        supabase.from('items').select('*').eq('id', id).maybeSingle(),
        supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('user_id', session?.user.id ?? '').order('created_at'),
      ]);
      if (i.error || !i.data) return setErr('This item couldn\'t be found.');
      setIt(i.data as Item); setSize((i.data as Item).size || ''); setNote((i.data as Item).note || '');
      setBoards((b.data as Board[]) || []);
    })();
  }, [id, session?.user.id]);

  async function save(patch: Partial<Item>) {
    if (!it) return;
    const before = it;
    setIt({ ...it, ...patch });
    const r = await supabase.from('items').update(patch).eq('id', it.id);
    if (r.error) { setIt(before); setErr(friendly(r.error)); } else setErr('');
  }

  async function remove() {
    Alert.alert('Delete this item?', 'It will be removed from your stash.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setBusy(true);
        const r = await supabase.from('items').delete().eq('id', it!.id);
        setBusy(false);
        if (r.error) setErr(friendly(r.error)); else router.back();
      } },
    ]);
  }

  const photos = it ? Array.from(new Set([it.image_url, ...(it.images || [])].filter(Boolean) as string[])) : [];
  const off = it ? percentOff(it) : 0;

  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.back} hitSlop={8}>
          <Text style={[s.backText, { color: t.text }]}>‹</Text>
        </Pressable>
      </View>
      {!it ? (
        err ? <Text style={[s.err, { padding: 18 }]}>{err}</Text> : <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />
      ) : (
        <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 60 }}>
            {photos.length ? (
              <View>
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
                  {photos.map((u) => (
                    <Image key={u} source={{ uri: u }} style={{ width, aspectRatio: 3 / 4 }} contentFit="cover" accessibilityLabel={it.title || 'Product photo'} />
                  ))}
                </ScrollView>
                {photos.length > 1 ? (
                  <View style={s.dots}>
                    {photos.map((u, n) => <View key={u} style={[s.dot, { backgroundColor: n === page ? t.text : t.line }]} />)}
                  </View>
                ) : null}
              </View>
            ) : null}
            <View style={s.body}>
              {it.brand ? <Text style={[s.brand, { color: t.muted }]}>{it.brand}</Text> : null}
              <Text style={[s.title, { color: t.text }]}>{it.title || 'Untitled'}</Text>
              <View style={s.priceRow}>
                <Text style={[s.price, { color: t.text }]}>{money(it.price, it.currency) || 'No price yet'}</Text>
                {off > 0 ? <Text style={[s.was, { color: t.muted }]}>{money(it.was_price, it.currency)}</Text> : null}
                {off > 0 ? <Text style={[s.off, { color: t.rose }]}>−{off}%</Text> : null}
              </View>

              <View style={[s.switchRow, { borderColor: t.line }]}>
                <Text style={[s.label, { color: t.text }]}>Sold out</Text>
                <Switch value={it.sold_out} onValueChange={(v) => save({ sold_out: v })} trackColor={{ true: t.button }} thumbColor={Platform.OS === 'ios' ? undefined : '#FFFFFF'} />
              </View>

              {it.sizes?.length ? (
                <View style={{ marginBottom: 14 }}>
                  <Text style={[s.small, { color: t.muted }]}>Size</Text>
                  <Chips items={it.sizes.map((z) => ({ id: z, label: z }))} value={it.size || ''} onChange={(z) => { setSize(z); save({ size: z }); }} />
                </View>
              ) : (
                <Field label="Size" value={size} onChangeText={setSize} onEndEditing={() => size !== (it.size || '') && save({ size: size.trim() || null })} />
              )}
              <Field
                label="Note"
                value={note}
                onChangeText={setNote}
                multiline
                placeholder="Colour, fit, who it's for…"
                onEndEditing={() => note !== (it.note || '') && save({ note: note.trim() || null })}
              />

              {boards.length ? (
                <View style={{ marginBottom: 18 }}>
                  <Text style={[s.small, { color: t.muted }]}>Board</Text>
                  <Chips
                    items={[{ id: '', label: 'No board' }, ...boards.map((b) => ({ id: b.id, label: b.name }))]}
                    value={it.board_id || ''}
                    onChange={(b) => save({ board_id: b || null })}
                  />
                </View>
              ) : null}

              {err ? <Text style={s.err}>{err}</Text> : null}
              <Button title={it.bought ? 'Move back to To buy' : 'Mark as bought'} onPress={() => save({ bought: !it.bought })} />
              {it.url ? <Button title="Open store page" quiet onPress={() => WebBrowser.openBrowserAsync(it.url!)} /> : null}
              <Pressable accessibilityRole="button" onPress={remove} disabled={busy} style={s.delete}>
                <Text style={s.deleteText}>Delete item</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { minHeight: 48, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 32, lineHeight: 34 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 10 },
  dot: { width: 6, height: 6 },
  body: { padding: 18 },
  brand: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
  title: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 30 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8, marginBottom: 18 },
  price: { fontSize: 18, fontWeight: '700' },
  was: { fontSize: 15, textDecorationLine: 'line-through' },
  off: { fontSize: 13, fontWeight: '700' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 18 },
  label: { fontSize: 15 },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
  delete: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  deleteText: { color: '#B3261E', fontSize: 14 },
});
