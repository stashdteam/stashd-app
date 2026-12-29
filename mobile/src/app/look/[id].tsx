import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BackBar } from '@/components/back-bar';
import { BoardPicker } from '@/components/board-picker';
import { Icon } from '@/components/icon';
import { SafetyMenu } from '@/components/safety-menu';
import { Empty } from '@/components/screen';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { photoList, usePhotos } from '@/lib/photos';
import { boardFor, defaultBoard, FIRST_BOARD_NAME, lastBoard, NEW_BOARD, rememberBoard } from '@/lib/boards';
import { money, percentOff, useHomeAmount, type Board } from '@/lib/data';
import { copyItem, recalledItem, shareItemLink } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

/** An item on someone else's board: look, open the store, or save a copy to one of my boards. */
export default function LookPage() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const mine = useCurrency();
  const homeAmt = useHomeAmount();
  const { width } = useWindowDimensions();
  const it = recalledItem(id);
  const [photos, failed] = usePhotos(photoList(it));
  const cover = photos[0];
  const [boards, setBoards] = useState<Board[]>([]);
  const [pick, setPick] = useState(false);
  const [target, setTarget] = useState('');
  const [newName, setNewName] = useState(FIRST_BOARD_NAME);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sharing, setSharing] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('user_id', session.user.id).order('created_at')
      .then(async (r) => {
        const list = (r.data as Board[]) || [];
        setBoards(list);
        const last = await lastBoard();
        setTarget((cur) => (cur && (cur === NEW_BOARD || list.some((b) => b.id === cur)) ? cur : defaultBoard(list.map((b) => b.id), last)));
      });
  }, [session]));

  if (!it) return <BackBar><Empty title="Item not found" text="Go back and open it again." /></BackBar>;
  const off = percentOff(it);

  async function save() {
    if (!session || !it) return;
    setBusy(true); setMsg('');
    try {
      const bid = await boardFor(session.user.id, target, newName);
      const e = await copyItem(it, session.user.id, bid, mine);
      if (e) throw e;
      rememberBoard(bid);
      setPick(false);
      setMsg(`Saved to ${boards.find((b) => b.id === bid)?.name || newName.trim()}.`);
      if (target === NEW_BOARD) setTarget(bid);
    } catch (e) {
      setMsg(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!it) return;
    setSharing(true); setMsg('');
    try {
      const token = await shareItemLink(it, !!session);
      if (token) it.share_token = token;
    } catch (e) {
      setMsg('Couldn\'t make a link. ' + friendly(e));
    } finally {
      setSharing(false);
    }
  }

  const shareBtn = (
    <Pressable accessibilityRole="button" accessibilityLabel="Share this item" onPress={share} disabled={sharing} style={s.shareBtn} hitSlop={6}>
      {sharing ? <ActivityIndicator color={t.accent} /> : <><Icon name="share" size={17} color={t.accent} /><Text style={[s.shareText, { color: t.accent }]}>Share</Text></>}
    </Pressable>
  );

  return (
    <BackBar right={<View style={{ flexDirection: 'row', alignItems: 'center' }}>{shareBtn}
      <SafetyMenu kind="item" targetId={it.id} owner={it.user_id ? { id: it.user_id } : null}
        onBlocked={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        {cover ? <Image key={cover} source={{ uri: cover }} enforceEarlyResizing onError={() => failed(cover)} style={{ width, aspectRatio: 3 / 4 }} contentFit="cover" accessibilityLabel={it.title || 'Product photo'} /> : null}
        <View style={s.body}>
          {it.brand ? <Text style={[s.brand, { color: t.muted }]}>{it.brand}</Text> : null}
          <Text style={[s.title, { color: t.text }]}>{it.title || 'Untitled'}</Text>
          <View style={s.priceRow}>
            <Text style={[s.price, { color: t.text }]}>{money(it.price, it.currency)}</Text>
            {off > 0 ? <Text style={[s.was, { color: t.muted }]}>{money(it.was_price, it.currency)}</Text> : null}
            {off > 0 ? <Text style={{ color: t.rose, fontWeight: '700' }}>−{off}%</Text> : null}
          </View>
          {it.currency && it.currency !== mine && homeAmt(it) != null ? <Text style={[s.meta, { color: t.muted }]}>≈ {money(homeAmt(it), mine, true)}</Text> : null}
          {it.sold_out ? <Text style={[s.meta, { color: t.muted }]}>Sold out right now</Text> : null}
          {it.url ? <Button title="Open store page" onPress={() => WebBrowser.openBrowserAsync(it.url!, { dismissButtonStyle: 'close', controlsColor: '#7A1F2E' })} /> : null}
          {session ? (
            pick ? (
              <View style={{ marginTop: 18 }}>
                <BoardPicker label="Save to" boards={boards.map((b) => ({ id: b.id, label: b.name }))} value={target} onChange={setTarget} newName={newName} onNewName={setNewName} />
                <Button title="Save here" busy={busy} onPress={save} />
              </View>
            ) : <Button quiet title="Save to my board" onPress={() => setPick(true)} />
          ) : <Button quiet title="Sign in to save" onPress={() => router.navigate('/profile')} />}
          {msg ? <Text style={[s.msg, { color: t.text }]} accessibilityLiveRegion="polite">{msg}</Text> : null}
        </View>
      </ScrollView>
    </BackBar>
  );
}

const s = StyleSheet.create({
  body: { padding: 18 },
  brand: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontFamily: Fonts.serif, fontSize: 26, marginTop: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8, marginBottom: 8 },
  price: { fontSize: 20, fontWeight: '700' },
  was: { fontSize: 15, textDecorationLine: 'line-through' },
  meta: { fontSize: 14, marginBottom: 8 },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 6 },
  msg: { marginTop: 12, fontSize: 15 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center' },
  shareText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
});
