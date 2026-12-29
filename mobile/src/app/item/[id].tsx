import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Icon } from '@/components/icon';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePageReader } from '@/components/page-reader';
import { useAuth, useCurrency } from '@/lib/auth';
import { isShein, pricesByLocation, sheinNote } from '@/lib/reader';
import { sharePrice } from '@/lib/shared';
import { photoList, usePhotos } from '@/lib/photos';
import { ago, applyPhoneRead, changeText, refreshOnServer, STATUS, type RefreshResult } from '@/lib/refresh';
import { rememberBoard } from '@/lib/boards';
import { money, percentOff, useHomeAmount, type Board, type Item } from '@/lib/data';
import { shareItemLink } from '@/lib/social';
import { openIssueDraft } from '@/lib/issues';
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
  const [note2, setNote2] = useState('');
  const [checking, setChecking] = useState(false);
  const [history, setHistory] = useState<{ price: number | null; currency: string | null; sold_out: boolean | null; checked_at: string }[]>([]);
  const mine = useCurrency();
  const homeAmt = useHomeAmount();
  const readOnPhone = usePageReader();
  const gallery = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    (async () => {
      const [i, b] = await Promise.all([
        supabase.from('items').select('*').eq('id', id).maybeSingle(),
        supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('user_id', session?.user.id ?? '').order('created_at'),
      ]);
      if (i.error || !i.data) return setErr('This item couldn\'t be found.');
      setIt(i.data as Item); setSize((i.data as Item).size || ''); setNote((i.data as Item).note || '');
      setBoards((b.data as Board[]) || []);
      loadHistory();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, session?.user.id]);

  async function loadHistory() {
    const h = await supabase.from('price_history').select('price, currency, sold_out, checked_at').eq('item_id', id).order('checked_at', { ascending: false }).limit(20);
    if (!h.error) setHistory(h.data || []);
  }

  /** Re-check price and stock: server first; for stores that block servers, read the page on the phone. */
  async function refresh(): Promise<RefreshResult | null> {
    if (!it?.url) return null;
    setChecking(true); setNote2('');
    let r = await refreshOnServer(it.id);
    if ('problem' in r || r.status === 'blocked' || r.status === 'no_product' || r.status === 'other_currency') {
      const read = await readOnPhone(it.url, pricesByLocation(it.url) ? 30000 : 20000, pricesByLocation(it.url));
      const local = await applyPhoneRead(it, read, mine);
      if (local) { r = local; sharePrice(it.url, { ...read, currency: read.currency || it.currency || '' }); }
    }
    setChecking(false);
    if ('problem' in r) { setNote2(r.problem); return null; }
    setIt((cur) => (cur ? { ...cur, ...r.item } as Item : cur));
    const m = (n?: number) => money(n, r.item.currency ?? it.currency);
    setNote2(r.changes.length ? r.changes.map((c) => changeText(c, m)).join(' · ') : STATUS[r.status] || `No change. Still ${money(r.item.price ?? it.price, r.item.currency ?? it.currency)}.`);
    loadHistory();
    return r;
  }

  async function toggleBought() {
    if (!it) return;
    // Get the latest price before it counts as spent.
    if (!it.bought && it.url) await refresh();
    save({ bought: !it.bought });
  }

  async function save(patch: Partial<Item>) {
    if (!it) return;
    const undo = Object.fromEntries(Object.keys(patch).map((k) => [k, it[k as keyof Item]])) as Partial<Item>;
    setIt((cur) => (cur ? { ...cur, ...patch } : cur));
    const r = await supabase.from('items').update(patch).eq('id', it.id);
    if (r.error) { setIt((cur) => (cur ? { ...cur, ...undo } : cur)); setErr(friendly(r.error)); } else setErr('');
  }

  const mineItem = !!it && (!it.user_id || it.user_id === session?.user.id);
  // Board owner or "Can add" member: can stop a link someone made.
  const [canEdit, setCanEdit] = useState(false);
  useEffect(() => {
    if (!it?.board_id || mineItem) return setCanEdit(mineItem);
    supabase.rpc('board_role', { bid: it.board_id }).then((r) => setCanEdit(r.data === 'owner' || r.data === 'editor'));
  }, [it?.board_id, mineItem]);
  const [sharing, setSharing] = useState(false);

  /** Make (or reuse) this item's link key, then open the share sheet. Works on any board I can see. */
  async function shareItem() {
    if (!it) return;
    setSharing(true);
    try {
      const token = await shareItemLink(it, !!session);
      if (token !== it.share_token) setIt((cur) => (cur ? { ...cur, share_token: token } : cur));
    } catch (e) {
      setErr('Couldn\'t make a link. ' + friendly(e));
    } finally {
      setSharing(false);
    }
  }

  function stopSharing() {
    Alert.alert('Stop sharing this item?', 'The link you sent will stop working. You can share it again any time (with a new link).', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop sharing', style: 'destructive', onPress: () => save({ share_token: null }) },
    ]);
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

  const [photos, failed] = usePhotos(photoList(it));
  const off = it ? percentOff(it) : 0;

  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.back} hitSlop={8}>
          <Text style={[s.backText, { color: t.text }]}>‹</Text>
        </Pressable>
        {it ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Share this item" onPress={shareItem} disabled={sharing} style={s.shareBtn} hitSlop={6}>
            {sharing ? <ActivityIndicator color={t.accent} /> : <><Icon name="share" size={17} color={t.accent} /><Text style={[s.refreshText, { color: t.accent }]}>Share</Text></>}
          </Pressable>
        ) : null}
      </View>
      {!it ? (
        err ? <Text style={[s.err, { padding: 18 }]}>{err}</Text> : <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />
      ) : (
        <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 60 }}>
            {photos.length ? (
              <View>
                <ScrollView
                  ref={gallery}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
                  {/* Only the photo on screen and its neighbours are loaded (store photos can be very large). */}
                  {photos.map((u, n) => Math.abs(n - page) <= 1 ? (
                    <Image key={u} source={{ uri: u }} enforceEarlyResizing onError={() => failed(u)} style={{ width, aspectRatio: 3 / 4 }} contentFit="cover" accessibilityLabel={it.title || 'Product photo'} />
                  ) : <View key={u} style={{ width, aspectRatio: 3 / 4 }} />)}
                </ScrollView>
                {photos.length > 1 ? (
                  <View style={s.dots}>
                    {photos.map((u, n) => <View key={u} style={[s.dot, { backgroundColor: n === page ? t.text : t.line }]} />)}
                  </View>
                ) : null}
                {page > 0 && photos[page] !== it.image_url ? (
                  <Pressable accessibilityRole="button" onPress={() => { save({ image_url: photos[page] }); setPage(0); gallery.current?.scrollTo({ x: 0, animated: false }); }} style={s.cover}>
                    <Text style={[s.refreshText, { color: t.accent }]}>Set as cover photo</Text>
                  </Pressable>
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
              {it.currency && it.currency !== mine && homeAmt(it) != null ? (
                <Text style={[s.checked, { color: t.muted, marginBottom: 4 }]}>
                  ≈ {money(homeAmt(it), mine, true)}
                </Text>
              ) : null}
              {isShein(it.url) && it.currency === 'USD' ? <Text style={[s.checked, { color: t.muted, marginBottom: 4 }]}>{sheinNote(mine)}</Text> : null}

              {it.url ? (
                // Price checks only for items with a store link (not ones added by hand).
                <View style={s.checkRow}>
                  <Text style={[s.checked, { color: t.muted }]}>
                    {it.last_checked_at ? `Checked ${ago(it.last_checked_at)}` : 'Checked automatically about once a day'}
                  </Text>
                  <Pressable accessibilityRole="button" onPress={refresh} disabled={checking} style={[s.refresh, s.refreshRow]} hitSlop={6}>
                    {checking ? null : <Icon name="refresh" size={13} color={t.accent} />}
                    <Text style={[s.refreshText, { color: t.accent }]}>{checking ? 'Checking…' : 'Refresh price'}</Text>
                  </Pressable>
                </View>
              ) : null}
              {it.url && (it.check_status === 'blocked' || it.check_status === 'other_currency') ? (
                <Text style={[s.checked, { color: t.muted, marginBottom: 8 }]}>
                  {storeName(it)} blocks automatic checks, so Stashd checks it on your phone when you open the app.
                </Text>
              ) : null}
              {note2 ? <Text style={[s.note2, { color: t.text }]} accessibilityLiveRegion="polite">{note2}</Text> : null}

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
                    items={boards.map((b) => ({ id: b.id, label: b.name }))}
                    value={it.board_id || ''}
                    onChange={(b) => { if (b) { save({ board_id: b }); rememberBoard(b); } }}
                  />
                </View>
              ) : null}

              {err ? <Text style={s.err}>{err}</Text> : null}
              <Button title={checking ? 'Checking the latest price…' : it.bought ? 'Move back to To buy' : 'Mark as bought'} busy={checking} onPress={toggleBought} />
              {it.url ? <Button title="Open store page" quiet onPress={() => WebBrowser.openBrowserAsync(it.url!, { dismissButtonStyle: 'close', controlsColor: '#7A1F2E' })} /> : null}
              {it.share_token && canEdit ? (
                <View style={[s.linkRow, { borderColor: t.line }]}>
                  <Icon name="link" size={16} color={t.muted} />
                  <Text style={[s.linkText, { color: t.muted }]}>Link is on. Anyone with it can see this item, but not your note.</Text>
                  <Pressable accessibilityRole="button" onPress={stopSharing} style={s.linkBtn} hitSlop={6}>
                    <Text style={[s.refreshText, { color: t.accent }]}>Stop</Text>
                  </Pressable>
                </View>
              ) : null}
              {history.length ? (
                <View style={[s.history, { borderTopColor: t.line }]}>
                  <Text style={[s.small, { color: t.muted }]}>Price history</Text>
                  {history.map((h) => (
                    <View key={h.checked_at} style={s.hRow}>
                      <Text style={[s.hDate, { color: t.muted }]}>{new Date(h.checked_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</Text>
                      <Text style={[s.hPrice, { color: t.text }]}>{money(h.price, h.currency)}{h.sold_out ? '  · Sold out' : ''}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {it.url ? (
                <Pressable accessibilityRole="button" style={s.delete} onPress={() => {
                  openIssueDraft({ url: it.url!, itemId: it.id, read: { title: it.title, brand: it.brand, price: it.price, currency: it.currency, was_price: it.was_price, sold_out: it.sold_out, images: it.images, image_url: it.image_url } });
                  router.push('/report-issue');
                }}>
                  <Text style={[s.reportText, { color: t.muted }]}>Wrong price or photos? Tell us</Text>
                </Pressable>
              ) : null}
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

/** "Zara", or the shop's web address when there's no store name. */
function storeName(it: Item) {
  if (it.brand) return it.brand;
  try { return new URL(String(it.url)).hostname.replace(/^www\./, ''); } catch { return 'This store'; }
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  reportText: { fontSize: 13, textDecorationLine: 'underline' },
  cover: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingHorizontal: 16, justifyContent: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingLeft: 2 },
  linkText: { flex: 1, fontSize: 13, lineHeight: 18, paddingVertical: 10 },
  linkBtn: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  back: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 32, lineHeight: 34 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 10 },
  dot: { width: 6, height: 6 },
  body: { padding: 18 },
  brand: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
  title: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 30 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8, marginBottom: 6 },
  checkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  checked: { fontSize: 13, flex: 1 },
  refresh: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  refreshRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  refreshText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  note2: { fontSize: 14, marginBottom: 12 },
  history: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 24, paddingTop: 14 },
  hRow: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center' },
  hDate: { fontSize: 14 },
  hPrice: { fontSize: 14, fontWeight: '600' },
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
