import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chips } from '@/components/chips';
import { usePageReader } from '@/components/page-reader';
import { Empty, Screen } from '@/components/screen';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { money, type Board } from '@/lib/data';
import { takePending } from '@/lib/pending';
import { convert } from '@/lib/rates';
import { currencyFromHost, findUrl, readLink, titleFromText, type ReadResult } from '@/lib/reader';
import { supabase } from '@/lib/supabase';
import { CURRENCIES, friendly } from '@/lib/validate';

const NEW = '__new__';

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
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState(mine);
  const [boards, setBoards] = useState<Board[]>([]);
  const [board, setBoard] = useState('');
  const [newBoard, setNewBoard] = useState('');
  const [busy, setBusy] = useState<'' | 'read' | 'save'>('');
  const [err, setErr] = useState('');

  // A link shared from another app (share menu) is read straight away.
  const readRef = useRef<(u?: string, shared?: string) => void>(() => {});
  const readOnPhone = usePageReader();
  useFocusEffect(useCallback(() => {
    takePending().then((x) => {
      if (!x) return;
      setP(null); setText(x.url || x.text);
      if (x.url) readRef.current(x.url, x.text);
      else setErr('We couldn\'t find a link in what you shared. Copy the product link and paste it here.');
    });
    // My boards, then boards friends shared with me where I "Can add".
    Promise.all([
      supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('user_id', uid).order('created_at'),
      supabase.from('board_members').select('b:boards(id, name, in_budget, budget, visibility)').eq('user_id', uid).eq('role', 'editor'),
    ]).then(([r, m]) => {
      const shared = ((m.data || []) as unknown as { b: Board | null }[]).map((x) => x.b).filter((b): b is Board => !!b)
        .map((b) => ({ ...b, name: '👥 ' + b.name }));
      setBoards([...((r.data as Board[]) || []), ...shared]);
    });
  }, [uid]));

  useEffect(() => { readRef.current = read; });

  function reset() {
    setText(''); setUrl(''); setP(null); setTitle(''); setPrice(''); setErr(''); setNewBoard('');
  }

  async function read(given?: string, shared = '') {
    setErr('');
    const u = findUrl(given ?? text);
    if (!u) return setErr('That doesn\'t look like a link. Copy the product link and paste it here.');
    setUrl(u); setBusy('read');
    // 1) Stashd's server reader. 2) If it's blocked or finds no price, read the page on the phone
    //    (works for stores that block servers, like Zara or Selfridges).
    let r = await readLink(u);
    if (!r.ok || r.price == null) {
      const local = await readOnPhone(u);
      if (local.ok) {
        const kept = Object.fromEntries(Object.entries(r).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
        r = r.ok ? { ...local, ...kept, price: local.price ?? r.price, was_price: local.was_price ?? r.was_price, currency: local.price != null ? local.currency || r.currency : r.currency } : local;
      }
    }
    setBusy('');
    const cur = r.currency || currencyFromHost(u) || mine;
    setP(r);
    setTitle(r.title || titleFromText(shared || text, u));
    setPrice(r.price != null ? String(r.price) : '');
    setCurrency(cur);
    if (!r.ok) setErr('Couldn\'t read this page. Add the name and price yourself.');
    else if (r.price == null) setErr('No price found on this page. Add it yourself.');
  }

  async function save() {
    setErr('');
    const n = price.trim() ? Number(price.replace(/[^\d.]/g, '')) : null;
    if (price.trim() && (n == null || Number.isNaN(n))) return setErr('Price should be a number.');
    setBusy('save');
    try {
      let boardId: string | null = board && board !== NEW ? board : null;
      if (board === NEW) {
        const name = newBoard.trim();
        if (!name) { setBusy(''); return setErr('Name your new board.'); }
        const b = await supabase.from('boards').insert({ name, user_id: uid }).select('id').single();
        if (b.error) throw b.error;
        boardId = b.data.id;
      }
      const home = n != null && currency !== mine ? await convert(n, currency, mine) : null;
      const r = await supabase.from('items').insert({
        user_id: uid, board_id: boardId, url, title: title.trim() || null, brand: p?.brand || null,
        image_url: p?.image_url || null, images: p?.images || [], price: n,
        was_price: p?.was_price ?? null, currency: n != null ? currency : null,
        home_price: home, home_currency: home != null ? mine : null,
        sold_out: !!p?.sold_out, sizes: p?.sizes || [],
      }).select('id').single();
      if (r.error) throw r.error;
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
            </>
          ) : (
            <>
              <View style={s.preview}>
                <View style={[s.ph, { backgroundColor: t.surface }]}>
                  {p.image_url ? <Image source={{ uri: p.image_url }} style={s.img} contentFit="cover" /> : null}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  {p.brand ? <Text style={[s.brand, { color: t.muted }]}>{p.brand}</Text> : null}
                  <Text numberOfLines={3} style={[s.title, { color: t.text }]}>{title || 'New item'}</Text>
                  {price ? <Text style={[s.price, { color: t.text }]}>{money(Number(price), currency)}</Text> : null}
                  {p.sold_out ? <Text style={[s.brand, { color: t.rose }]}>Sold out</Text> : null}
                </View>
              </View>
              {err ? <Text style={s.err}>{err}</Text> : null}
              <Field label="Name" value={title} onChangeText={setTitle} />
              <Field label="Price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0" />
              <Text style={[s.small, { color: t.muted }]}>Currency</Text>
              <Chips
                items={Array.from(new Set([currency, ...CURRENCIES])).map((c) => ({ id: c, label: c }))}
                value={currency}
                onChange={setCurrency}
              />
              <Text style={[s.small, { color: t.muted, marginTop: 16 }]}>Board</Text>
              <Chips
                items={[{ id: '', label: 'No board' }, ...boards.map((b) => ({ id: b.id, label: b.name })), { id: NEW, label: '+ New board', dashed: true }]}
                value={board}
                onChange={setBoard}
              />
              {board === NEW ? <View style={{ marginTop: 12 }}><Field label="New board name" value={newBoard} onChangeText={setNewBoard} maxLength={60} /></View> : null}
              <View style={{ height: 16 }} />
              <Button title="Stash it" busy={busy === 'save'} onPress={save} />
              <Button title="Cancel" quiet onPress={reset} />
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
  ph: { width: 96, aspectRatio: 3 / 4, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  brand: { fontSize: 10, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 23 },
  price: { fontSize: 15, fontWeight: '700' },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
});
