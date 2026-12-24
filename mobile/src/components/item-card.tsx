import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';
import { useCurrency } from '@/lib/auth';
import { money, percentOff, type Item } from '@/lib/data';
import { photoList, usePhotos } from '@/lib/photos';

/** Grid card: 3:4 photo edge to edge, tag, store, title (max 2 lines), price (+ ≈ my currency). */
export function ItemCard({ it, onPress, home }: { it: Item; onPress: () => void; home?: number | null }) {
  const t = useTheme();
  const mine = useCurrency();
  const other = !!it.currency && it.currency !== mine && home != null;
  const [photos, failed] = usePhotos(photoList(it));
  const shown = photos.slice(0, 6);
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const off = percentOff(it);
  const tag = it.sold_out ? 'Sold out' : off > 0 ? '−' + off + '%' : '';
  const dropped = it.price_changed_at && it.prev_price != null && it.price != null && Number(it.price) < Number(it.prev_price) &&
    Date.now() - new Date(it.price_changed_at).getTime() < 14 * 864e5;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[it.brand, it.title, money(it.price, it.currency), other ? 'about ' + money(home, mine, true) : '', it.sold_out ? 'sold out' : '', dropped ? 'price dropped' : ''].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
      <View style={[s.ph, { backgroundColor: t.mode === 'dark' ? '#2E1A20' : '#F3E8EA' }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {shown.length > 1 && w ? (
          // Swipe through the photos right on the board; a tap still opens the item.
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} nestedScrollEnabled
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}>
            {shown.map((u) => <Image key={u} source={{ uri: u }} style={{ width: w, height: '100%' }} contentFit="cover" transition={150} onError={() => failed(u)} />)}
          </ScrollView>
        ) : shown[0] ? <Image key={shown[0]} source={{ uri: shown[0] }} style={s.img} contentFit="cover" transition={150} onError={() => failed(shown[0])} /> : null}
        {shown.length > 1 ? (
          <View style={s.dots} pointerEvents="none">
            {shown.map((u, n) => <View key={u} style={[s.dot, { backgroundColor: n === page ? '#FFFFFF' : 'rgba(255,255,255,0.5)' }]} />)}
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
  dot: { width: 5, height: 5, borderRadius: 3, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 1, shadowOffset: { width: 0, height: 0 } },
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
