import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';
import { useCurrency } from '@/lib/auth';
import { money, percentOff, type Item } from '@/lib/data';
import { photoList, usePhotos } from '@/lib/photos';

type Props = { it: Item; onOpen: (it: Item) => void; home?: number | null };

/**
 * Grid card: 3:4 photo edge to edge, tag, store, title (max 2 lines), price (+ ≈ my currency).
 * Memoised: the Stash grid re-reads items every time it comes back into view, so a card only
 * redraws when something it shows has changed (keeps scrolling and tab switches smooth).
 */
export const ItemCard = memo(ItemCardView, (a, b) => a.onOpen === b.onOpen && a.home === b.home && sameCard(a.it, b.it));

const SHOWN: (keyof Item)[] = ['id', 'title', 'brand', 'url', 'image_url', 'price', 'was_price', 'currency', 'sold_out', 'price_changed_at', 'prev_price'];
function sameCard(a: Item, b: Item) {
  if (a === b) return true;
  if (SHOWN.some((k) => a[k] !== b[k])) return false;
  const x = a.images || [], y = b.images || [];
  return x.length === y.length && x.every((u, n) => u === y[n]);
}

function ItemCardView({ it, onOpen, home }: Props) {
  const t = useTheme();
  const mine = useCurrency();
  const other = !!it.currency && it.currency !== mine && home != null;
  const [photos, failed] = usePhotos(photoList(it));
  const shown = photos.slice(0, 5);
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const off = percentOff(it);
  const tag = it.sold_out ? 'Sold out' : off > 0 ? '−' + off + '%' : '';
  const dropped = it.price_changed_at && it.prev_price != null && it.price != null && Number(it.price) < Number(it.prev_price) &&
    Date.now() - new Date(it.price_changed_at).getTime() < 14 * 864e5;
  return (
    <Pressable
      onPress={() => onOpen(it)}
      accessibilityRole="button"
      accessibilityLabel={[it.brand, it.title, money(it.price, it.currency), other ? 'about ' + money(home, mine, true) : '', it.sold_out ? 'sold out' : '', dropped ? 'price dropped' : ''].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
      <View style={[s.ph, { backgroundColor: t.mode === 'dark' ? '#2E1A20' : '#F3E8EA' }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {shown.length > 1 && w ? (
          // Swipe through the photos right on the board; a tap still opens the item. Each page is exactly the
          // card's 3:4 photo box; only the photos next to the one on screen are loaded. enforceEarlyResizing (on every
          // product photo): shrink big store photos while decoding, off the main thread. Without it iOS resized them on
          // the main thread, and build 27 was closed by iOS for freezing 10 s (crash log 25 Dec 2026).
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} nestedScrollEnabled
            style={{ width: w, height: w * 4 / 3 }} decelerationRate="fast" disableIntervalMomentum
            scrollEventThrottle={32} onScroll={(e) => { const n = Math.round(e.nativeEvent.contentOffset.x / w); if (n !== page) setPage(n); }}>
            {shown.map((u, n) => Math.abs(n - page) <= 1
              ? <Image key={u} source={{ uri: u }} enforceEarlyResizing style={{ width: w, height: w * 4 / 3 }} contentFit="cover" transition={120} recyclingKey={u} onError={() => failed(u)} />
              : <View key={u} style={{ width: w, height: w * 4 / 3 }} />)}
          </ScrollView>
        ) : shown[0] ? <Image key={shown[0]} source={{ uri: shown[0] }} enforceEarlyResizing style={s.img} contentFit="cover" transition={150} onError={() => failed(shown[0])} /> : null}
        {shown.length > 1 && w ? (
          <View style={s.dots} pointerEvents="none">
            {shown.map((u, n) => <View key={u} style={[s.dot, n === page ? s.dotOn : null]} />)}
          </View>
        ) : null}
        {tag ? (
          <View style={[s.tag, { backgroundColor: it.sold_out ? '#3A1118' : '#FFFFFF' }]}>
            <Text style={[s.tagText, { color: it.sold_out ? '#FFFFFF' : '#3A1118' }]}>{tag}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.meta}>
        {it.brand ? <Text numberOfLines={1} style={[s.brand, { color: t.muted }]}>{it.brand}</Text> : null}
        <Text numberOfLines={2} style={[s.title, { color: t.text }]}>{it.title || it.url || 'Untitled'}</Text>
        <Text style={[s.price, { color: t.text }]}>{money(it.price, it.currency)}</Text>
        {other ? <Text style={[s.home, { color: t.muted }]}>≈ {money(home, mine, true)}</Text> : null}
        {dropped ? (
          <View style={s.drop}>
            <Icon name="down" size={11} color={t.rose} />
            <Text style={[s.dropText, { color: t.rose }]}>Price dropped</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { flex: 1, maxWidth: '50%', marginBottom: 18 },
  ph: { aspectRatio: 3 / 4, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  dots: { position: 'absolute', bottom: 8, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  // Small dots on the photo; the current one is wider (easy to see on light and dark photos).
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.25)' },
  dotOn: { width: 12, backgroundColor: '#FFFFFF' },
  tag: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 6, paddingVertical: 3 },
  tagText: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  meta: { paddingHorizontal: 10, paddingTop: 8, gap: 2 },
  brand: { fontSize: 10, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontSize: 13, lineHeight: 17 },
  price: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  home: { fontSize: 12 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  dropText: { fontSize: 11, fontWeight: '600' },
});
