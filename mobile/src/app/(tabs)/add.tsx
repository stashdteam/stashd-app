import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { BoardPicker } from '@/components/board-picker';
import { Chips } from '@/components/chips';
import { Icon } from '@/components/icon';
import { usePageReader, usePageReaderCancel, usePageReport } from '@/components/page-reader';
import { Empty, Screen } from '@/components/screen';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { boardFor, defaultBoard, FIRST_BOARD_NAME, lastBoard, NEW_BOARD, rememberBoard } from '@/lib/boards';
import { money, type Board } from '@/lib/data';
import { takePending } from '@/lib/pending';
import { choosePhoto, uploadPhoto } from '@/lib/photo';
import { convert } from '@/lib/rates';
import { findStashed, type Stashed } from '@/lib/duplicates';
import { photoList, usePhotos } from '@/lib/photos';
import { isShein, sheinNote } from '@/lib/reader';
import { onMyShein, storeFor, useConnectedStores } from '@/lib/stores';
import { sharePrice } from '@/lib/shared';
import { isTemu, temuPhotos } from '@/lib/reader';
import { currencyFromHost, findUrl, pricesByLocation, readLink, titleFromText, type ReadResult } from '@/lib/reader';
import { supabase } from '@/lib/supabase';
import { CURRENCIES, friendly } from '@/lib/validate';

const has = (r: ReadResult | null) => !!r && r.ok && r.price != null;
const wait = (ms: number) => new Promise<null>((res) => setTimeout(() => res(null), ms));

/**
 * Server result when it has a price; otherwise the phone's read, keeping the server's extra details.
 * The phone's price wins when the store prices by location (the server isn't where the shopper is)
 * or when the two disagree on the currency.
 */
function merge(srv: ReadResult | null, loc: ReadResult | null, preferPhone = false): ReadResult {
  const phoneFirst = has(loc) && (preferPhone || (has(srv) && !!loc!.currency && !!srv!.currency && loc!.currency !== srv!.currency));
  if (has(srv) && !phoneFirst) return srv!;
  if (loc?.login) return srv?.login || !srv?.ok ? loc : { ...loc, images: srv.images?.length ? srv.images : loc.images };
  if (!loc?.ok) return srv || loc || { ok: false, error: 'error' };
  if (!srv?.ok) return loc;
  const kept = Object.fromEntries(Object.entries(srv).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  const images = (loc.images?.length || 0) >= (srv.images?.length || 0) ? loc.images : srv.images;
  return {
    ...loc, ...kept, images, image_url: loc.image_url || srv.image_url,
    price: loc.price ?? srv.price, was_price: loc.price != null ? loc.was_price : srv.was_price,
    currency: loc.price != null ? loc.currency || srv.currency : srv.currency,
    sold_out: loc.price != null ? loc.sold_out : srv.sold_out,
  };
}

export default function AddScreen() {
  const { session } = useAuth();
  if (!session) {
    return (
      <Screen title="Add">
        <Empty title="Stash a link" text="Sign in first, then paste any product link here. A link you shared is kept for you." />
        <View style={{ marginTop: 24 }}><Button title="Sign in" onPress={() => router.navigate('/profile')} /></View>
      </Screen>
    );
  }
  return <AddForm uid={session.user.id} />;
}

function AddForm({ uid }: { uid: string }) {
  const t = useTheme();
  const mine = useCurrency();
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [p, setP] = useState<ReadResult | null>(null);
  // Photos that load (back-office or broken addresses dropped), so the cover is never blank.
  const [pPhotos, photoFailed] = usePhotos(photoList(p));
  const pCover = pPhotos[0] || '';
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState(mine);
  const [boards, setBoards] = useState<Board[]>([]);
  const [board, setBoard] = useState('');
  const [newBoard, setNewBoard] = useState(FIRST_BOARD_NAME);
  const [approx, setApprox] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'read' | 'save'>('');
  const [manual, setManual] = useState(false);
  const [brand, setBrand] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState('');
  const [nameErr, setNameErr] = useState('');
  const [hint, setHint] = useState('');
  // What the phone read (when its price is the one shown), to share with others who saved the same product.
  const phoneRead = useRef<ReadResult | null>(null);
  const { saved: connected } = useConnectedStores();
  const store = url && !manual ? storeFor(url, connected) : null;
  const storeOn = !!store && !!connected[store.key] && connected[store.key].ok !== false;
  const connectStore = () => store && router.push({ pathname: '/connect', params: { key: store.key, name: store.name, url: store.url } });
  // Coming back from Connect: read the same link again with the new country / sign-in.
  const connectedAt = store ? connected[store.key]?.at : undefined;
  const lastAt = useRef(connectedAt);
  useEffect(() => {
    if (connectedAt && connectedAt !== lastAt.current && url && busy !== 'read') read(url);
    lastAt.current = connectedAt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedAt]);
  const [err, setErr] = useState('');

  // A link shared from another app (share menu) is read straight away.
  const readRef = useRef<(u?: string, shared?: string) => void>(() => {});
  const readOnPhone = usePageReader();
  const cancelPhone = usePageReaderCancel();
  const pageReport = usePageReport();
  const [reporting, setReporting] = useState(false);
  const [dup, setDup] = useState<Stashed | null>(null);
  /** Wrong price or photos: make a report of what Stashd sees on this page, to send to the Stashd team. */
  async function sendReport() {
    if (!url || reporting) return;
    setReporting(true); setErr('');
    const r = await pageReport(url);
    setReporting(false);
    if (!r) return setErr('Couldn\'t make a report for this page. Try again in a moment.');
    const saw = p ? ['STASHDREAD', p.price ?? '-', p.currency || '-', 'was', p.was_price ?? '-', 'photos', (p.images || []).length, Platform.OS].join(' ') : '';
    await Share.share({ message: saw + '\n' + r }).catch(() => {});
  }
  useFocusEffect(useCallback(() => {
    takePending().then((x) => {
      if (!x) return;
      setP(null); setText(x.url || x.text);
      if (x.url) readRef.current(x.url, x.text);
      else setErr('We couldn\'t find a link in what you shared. Copy the product link and paste it here.');
    });
    // My boards, then boards friends shared with me where I "Can add".
    Promise.all([
      lastBoard(),
      supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('user_id', uid).order('created_at'),
      supabase.from('board_members').select('b:boards(id, name, in_budget, budget, visibility)').eq('user_id', uid).eq('role', 'editor'),
    ]).then(([last, r, m]) => {
      const shared = ((m.data || []) as unknown as { b: Board | null }[]).map((x) => x.b).filter((b): b is Board => !!b)
        .map((b) => ({ ...b, name: b.name + ' · shared', shared: true }));
      const all = [...((r.data as Board[]) || []), ...shared];
      setBoards(all);
      setBoard((cur) => (cur && (cur === NEW_BOARD || all.some((b) => b.id === cur)) ? cur : defaultBoard(all.map((b) => b.id), last)));
    });
  }, [uid]));

  useEffect(() => { readRef.current = read; });

  // "≈ EGP 1,234" when the store's price is in another currency.
  useEffect(() => {
    const n = Number(price.replace(/[^\d.]/g, ''));
    if (!price.trim() || Number.isNaN(n) || currency === mine) { setApprox(null); return; }
    let on = true;
    convert(n, currency, mine).then((v) => on && setApprox(v));
    return () => { on = false; };
  }, [price, currency, mine]);

  function reset() {
    setDup(null);
    setText(''); setUrl(''); setP(null); setTitle('');  setPrice(''); setErr(''); setNewBoard(FIRST_BOARD_NAME);
    setManual(false); setBrand(''); setLink(''); setNote(''); setPhoto(''); setNameErr(''); setHint('');
  }

  async function read(given?: string, shared = '') {
    setErr('');
    const u = findUrl(given ?? text);
    if (!u) return setErr('That doesn\'t look like a link. Copy the product link and paste it here.');
    setUrl(u); setBusy('read'); setDup(null);
    const already = findStashed(uid, u).catch(() => null);
    // Stashd's server reader and the on-phone reader (for stores that block servers, like Zara
    // or Selfridges) start together; the first one with a price wins, so nobody waits twice.
    const server = readLink(u);
    const st0 = storeFor(u, connected);
    const slow = pricesByLocation(u) || (!!st0 && !!connected[st0.key]);
    const phone = readOnPhone(onMyShein(u, connected), slow ? 30000 : 20000, slow);
    let srv: ReadResult | null = null;
    let loc: ReadResult | null = null;
    const first = await Promise.race([server.then((x) => { srv = x; return 's'; }), phone.then((x) => { loc = x; return 'p'; })]);
    const st = storeFor(u, connected);
    const local = pricesByLocation(u) || (!!st && !!connected[st.key] && connected[st.key].ok !== false);
    if (first === 's') {
      if (has(srv) && !local) cancelPhone(); else loc = await phone;
    } else if (has(loc)) {
      srv = await Promise.race([server, wait(1500)]); // a moment for the server's extra photos and sizes
    } else {
      srv = await server;
    }
    let r = merge(srv, loc, local);
    // Temu: the link itself carries the product photos, so there's always a photo.
    const tp = isTemu(u) ? temuPhotos(u) : [];
    if (tp.length && (r.price == null || !r.images?.length)) {
      r = { ...r, ok: true, brand: r.brand || 'Temu', login: r.price == null || r.login,
        images: r.images?.length ? r.images : tp, image_url: r.image_url || tp[0] };
    }
    setBusy('');
    const cur = r.currency || currencyFromHost(u) || mine;
    phoneRead.current = has(loc) && loc!.price === r.price ? { ...loc!, currency: r.currency || loc!.currency } : null;
    setP(r);
    already.then(setDup);
    setTitle(r.title || titleFromText(shared || text, u));
    setPrice(r.price != null ? String(r.price) : '');
    setCurrency(cur);
    const stOn = !!st && !!connected[st.key] && connected[st.key].ok !== false;
    const sawLogin = !!(loc as ReadResult | null)?.login;
    if (r.login && stOn && !sawLogin) setHint('Temu didn\'t show Stashd a price this time. We kept the photo: add the name and price below, and send a page report (at the bottom) so we can fix it.');
    else if (r.login) setHint('Temu only shows prices after you sign in. We kept the photo: add the name and price below, or');
    else if (!r.ok) setHint('Couldn\'t read this page. Add the name, price and a photo yourself.');
    else if (r.price == null) setHint('No price found on this page. Add it below.');
    else setHint('');
  }

  /** No link: start an empty item with my currency. */
  function startManual() {
    reset(); setManual(true); setCurrency(mine);
    setP({ ok: true, title: '', brand: '', image_url: '', images: [], price: null, was_price: null, currency: mine, sold_out: false, sizes: [] });
  }

  async function save() {
    setErr(''); setNameErr('');
    if (manual && !title.trim()) { setNameErr('Give it a name so you can find it later.'); return setErr('Add a name to stash it.'); }
    const typedLink = manual && link.trim() ? findUrl(link) : '';
    if (manual && link.trim() && !typedLink) return setErr('That link doesn\'t look right. Check it, or leave it empty.');
    const n = price.trim() ? Number(price.replace(/[^\d.]/g, '')) : null;
    if (price.trim() && (n == null || Number.isNaN(n))) return setErr('Price should be a number.');
    setBusy('save');
    try {
      const boardId = await boardFor(uid, board, newBoard);
      const image = photo ? await uploadPhoto(uid, photo).catch(() => { throw new Error('Couldn\'t upload the photo. Check your connection and try again.'); }) : pCover || null;
      const home = n != null && currency !== mine ? await convert(n, currency, mine) : null;
      const r = await supabase.from('items').insert({
        user_id: uid, board_id: boardId, url: manual ? typedLink || null : url, title: title.trim() || null,
        brand: (manual ? brand.trim() : p?.brand) || null, note: note.trim() || null,
        image_url: image, images: photo ? [image] : pPhotos, price: n,
        was_price: p?.was_price ?? null, currency: n != null ? currency : null,
        home_price: home, home_currency: home != null ? mine : null,
        sold_out: !!p?.sold_out, sizes: p?.sizes || [],
      }).select('id').single();
      if (r.error) throw r.error;
      const pr = phoneRead.current;
      if (!manual && pr && n === pr.price && currency === pr.currency) sharePrice(url, pr);
      rememberBoard(boardId);
      reset();
      router.navigate('/');
    } catch (e) {
      setErr(friendly(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <Screen title="Add" scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          {!p ? (
            <>
              <Text style={[s.p, { color: t.muted }]}>
                Paste a product link here, or tap Share in Instagram, TikTok, Safari or any store app and pick Stashd.
              </Text>
              <Field
                label="Product link"
                value={text}
                onChangeText={setText}
                placeholder="https://"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={() => read()}
              />
              {err ? <Text style={s.err}>{err}</Text> : null}
              <Button title={busy === 'read' ? 'Reading…' : 'Read link'} busy={busy === 'read'} onPress={() => read()} />
              {busy === 'read' ? <Text style={[s.help, { color: t.muted }]}>Reading the page. Some stores take a few seconds.</Text> : null}
              <View style={s.or}>
                <View style={[s.orLine, { backgroundColor: t.line }]} />
                <Text style={[s.small, { color: t.muted, marginBottom: 0 }]}>No link?</Text>
                <View style={[s.orLine, { backgroundColor: t.line }]} />
              </View>
              <Pressable accessibilityRole="button" onPress={startManual} disabled={busy === 'read'} style={({ pressed }) => [s.manualCard, { borderColor: t.line, backgroundColor: t.surface }, pressed && { opacity: 0.8 }]}>
                <Icon name="camera" size={24} color={t.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.manualTitle, { color: t.text }]}>Add it yourself</Text>
                  <Text style={[s.help, { color: t.muted, marginTop: 2 }]}>Snap or pick a photo, then add the name and price. Great for things you saw in a shop.</Text>
                </View>
              </Pressable>
            </>
          ) : (
            <>
              <View style={s.preview}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={photo || pCover ? 'Change photo' : 'Add a photo'}
                  onPress={() => choosePhoto(setPhoto, setErr, !!(photo || pCover))}
                  style={[s.ph, { backgroundColor: t.surface, borderColor: t.accent }, !(photo || pCover) && s.phEmpty]}>
                  {photo || pCover ? (
                    <>
                      <Image key={photo || pCover} source={{ uri: photo || pCover }} style={s.img} contentFit="cover" onError={() => { if (!photo) photoFailed(pCover); }} />
                      <View style={s.phBadge}><Text style={s.phBadgeText}>Change</Text></View>
                    </>
                  ) : (
                    <View style={s.phInner}>
                      <Icon name="camera" size={22} color={t.accent} />
                      <Text style={[s.phText, { color: t.accent }]}>Add photo</Text>
                    </View>
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: 4 }}>
                  {manual ? <Text style={[s.small, { color: t.muted }]}>Add it yourself</Text> : null}
                  {(manual ? brand : p.brand) ? <Text style={[s.brand, { color: t.muted }]}>{manual ? brand : p.brand}</Text> : null}
                  <Text numberOfLines={3} style={[s.title, { color: title ? t.text : t.muted }]}>{title || (manual ? 'Name it below' : 'New item')}</Text>
                  {price ? <Text style={[s.price, { color: t.text }]}>{money(Number(price), currency)}</Text> : null}
                  {approx != null ? <Text style={[s.approx, { color: t.muted }]}>≈ {money(approx, mine, true)}</Text> : null}
                  {p.sold_out ? <Text style={[s.brand, { color: t.rose }]}>Sold out</Text> : null}
                </View>
              </View>
              {dup ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`You already have this Stashd in ${dup.board}${dup.bought ? ' and it\'s bought' : ''}. Open it`}
                  onPress={() => router.push({ pathname: '/item/[id]', params: { id: dup.id } })}
                  style={[s.dup, { borderColor: t.rose, backgroundColor: t.surface }]}>
                  <Text style={[s.dupText, { color: t.text }]}>
                    You already have this Stashd in <Text style={{ fontWeight: '700' }}>{dup.board}</Text>{dup.bought ? ' and it\'s bought' : ''}.
                  </Text>
                  <Text style={[s.dupLink, { color: t.accent }]}>Open it</Text>
                </Pressable>
              ) : null}
              {!manual && isShein(url) && !storeOn ? (
                <Text style={[s.hint, { color: t.text, backgroundColor: t.surface }]}>
                  Shein shows US dollars until you pick your country. <Text style={[s.dupLink, { color: t.accent }]} onPress={connectStore}>Connect Shein</Text> once and Stashd reads your own prices. For now we convert the USD price to {mine}.
                </Text>
              ) : !manual && isShein(url) && p?.currency === 'USD' ? (
                <Text style={[s.hint, { color: t.text, backgroundColor: t.surface }]}>{sheinNote(mine)}</Text>
              ) : null}
              {hint ? (
                <Text style={[s.hint, { color: t.text, backgroundColor: t.surface }]}>
                  {hint}{p?.login && store && hint.endsWith(', or') ? <>{' '}<Text style={[s.dupLink, { color: t.accent }]} onPress={connectStore}>{storeOn ? `Sign in to ${store.name} again` : `Connect ${store.name}`}</Text>{storeOn ? '' : ' once and Stashd reads your prices.'}</> : null}
                </Text>
              ) : null}
              <Field label={manual ? 'Name (needed)' : 'Name'} value={title} onChangeText={(v) => { setTitle(v); if (v.trim()) setNameErr(''); }} error={nameErr} placeholder={manual ? 'e.g. Linen shirt in sand' : undefined} maxLength={140} returnKeyType="next" />
              {manual ? <Field label="Store (optional)" value={brand} onChangeText={setBrand} placeholder="e.g. Zara" maxLength={60} autoCapitalize="words" /> : null}
              <Field label={manual ? 'Price (optional)' : 'Price'} value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0" />
              <Text style={[s.small, { color: t.muted }]}>Currency</Text>
              <Chips
                items={Array.from(new Set([currency, ...CURRENCIES])).map((c) => ({ id: c, label: c }))}
                value={currency}
                onChange={setCurrency}
              />
              {manual ? (
                <View style={{ marginTop: 16 }}>
                  <Field label="Link (optional)" value={link} onChangeText={setLink} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                </View>
              ) : <View style={{ height: 16 }} />}
              <BoardPicker
                boards={boards.map((b) => ({ id: b.id, label: b.name, dashed: (b as Board & { shared?: boolean }).shared }))}
                value={board}
                onChange={setBoard}
                newName={newBoard}
                onNewName={setNewBoard}
              />
              <View style={{ height: 16 }} />
              <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={300} placeholder="Size, colour, who it's for…" />
              {err ? <Text style={s.err} accessibilityLiveRegion="polite">{err}</Text> : null}
              <Button title={busy === 'save' ? (photo ? 'Uploading photo…' : 'Stashing…') : 'Stash it'} busy={busy === 'save'} onPress={save} />
              <Button title="Cancel" quiet onPress={reset} />
              {url && Platform.OS !== 'web' ? (
                <Pressable accessibilityRole="button" onPress={sendReport} disabled={reporting} style={s.report} hitSlop={4}>
                  {reporting ? <ActivityIndicator color={t.muted} /> : null}
                  <Text style={[s.reportText, { color: t.muted }]}>{reporting ? 'Making a page report…' : 'Wrong price or photos? Send a page report'}</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { padding: 18, paddingBottom: 60 },
  p: { fontSize: 15, lineHeight: 21, marginBottom: 18 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
  preview: { flexDirection: 'row', gap: 14, marginBottom: 20 },
  ph: { width: 108, aspectRatio: 3 / 4, overflow: 'hidden' },
  phEmpty: { borderWidth: 1, borderStyle: 'dashed' },
  phInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  phText: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  phBadge: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 4, backgroundColor: 'rgba(58,17,24,0.72)', alignItems: 'center' },
  phBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  help: { fontSize: 13, lineHeight: 18 },
  hint: { fontSize: 14, lineHeight: 20, padding: 12, marginBottom: 14 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 28, marginBottom: 14 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  manualCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 72, borderWidth: StyleSheet.hairlineWidth },
  manualTitle: { fontFamily: Fonts.serif, fontSize: 19 },
  img: { width: '100%', height: '100%' },
  brand: { fontSize: 10, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 23 },
  price: { fontSize: 15, fontWeight: '700' },
  approx: { fontSize: 13 },
  dup: { borderWidth: 1, padding: 12, marginBottom: 12, gap: 6 },
  dupText: { fontSize: 14, lineHeight: 20 },
  dupLink: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  report: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  reportText: { fontSize: 13, textDecorationLine: 'underline' },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
});
