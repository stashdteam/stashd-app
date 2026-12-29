import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { initial, type Cover, type Person } from '@/lib/social';

/** Round initial avatar (the only round shape in the app, like the website). */
export function Avatar({ p, size = 40 }: { p?: Person | { name?: string | null; username?: string | null } | null; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.button, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontFamily: Fonts.serif, fontSize: size * 0.42 }}>{initial(p)}</Text>
    </View>
  );
}

/** Person in a list: avatar, name, @username, optional thing on the right. */
export function PersonRow({ p, onPress, right }: { p: Person; onPress?: () => void; right?: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={[s.row, { borderBottomColor: t.line }]}>
      <Avatar p={p} />
      <View style={{ flex: 1 }}>
        <Text style={[s.name, { color: t.text }]} numberOfLines={1}>{p.name || p.username}</Text>
        {p.username ? <Text style={[s.small, { color: t.muted }]}>@{p.username}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

/** Board tile: one big photo + two small ones, name, and a line under it. */
export function BoardTile({ name, cover, line, tag, onPress, onLongPress }: { name: string; cover?: Cover; line: string; tag?: string; onPress: () => void; onLongPress?: () => void }) {
  const t = useTheme();
  const bg = t.mode === 'dark' ? '#2E1A20' : '#F3E8EA';
  const im = (u: string | undefined, st: object) => (
    <View style={[st, { backgroundColor: bg }]}>{u ? <Image source={{ uri: u }} enforceEarlyResizing style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}</View>
  );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${line}`} accessibilityHint={onLongPress ? 'Long press to share' : undefined}
      accessibilityActions={onLongPress ? [{ name: 'longpress', label: 'Share' }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') onLongPress?.(); }}
      onPress={onPress} onLongPress={onLongPress} delayLongPress={350} style={({ pressed }) => [s.tile, pressed && { opacity: 0.85 }]}>
      <View style={s.collage}>
        {im(cover?.imgs[0], s.c1)}
        <View style={s.col2}>{im(cover?.imgs[1], s.c2)}{im(cover?.imgs[2], s.c2)}</View>
        {tag ? <View style={[s.tag, { backgroundColor: t.background }]}><Text style={[s.tagText, { color: t.text }]}>{tag}</Text></View> : null}
      </View>
      <Text style={[s.tname, { color: t.text }]} numberOfLines={1}>{name}</Text>
      <Text style={[s.small, { color: t.muted }]} numberOfLines={1}>{line}</Text>
    </Pressable>
  );
}

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Small uppercase section heading. */
export function Sec({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[s.sec, { color: t.muted }]}>{children}</Text>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 16, fontWeight: '600' },
  small: { fontSize: 13, marginTop: 2 },
  tile: { flex: 1, marginBottom: 18 },
  collage: { flexDirection: 'row', aspectRatio: 1.25, gap: 2 },
  c1: { flex: 2 },
  col2: { flex: 1, gap: 2 },
  c2: { flex: 1 },
  tag: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 6, paddingVertical: 3 },
  tagText: { fontSize: 10, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  tname: { fontFamily: Fonts.serif, fontSize: 18, marginTop: 8 },
  sec: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginTop: 22, marginBottom: 8 },
});
