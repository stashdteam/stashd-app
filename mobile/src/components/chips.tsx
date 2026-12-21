import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** A row of small square chips; the selected one is filled. */
export function Chips<T extends string>({ items, value, onChange, label, wrap }: {
  items: { id: T; label: string; dashed?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  /** Show every chip on as many lines as needed, instead of one scrolling row. */
  wrap?: boolean;
}) {
  const t = useTheme();
  const chips = items.map((c) => {
        const on = c.id === value;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(c.id)}
            style={[s.chip, { borderColor: on ? t.text : t.line, backgroundColor: on ? t.text : 'transparent', borderStyle: c.dashed ? 'dashed' : 'solid' }]}>
            <Text style={[s.text, { color: on ? t.background : t.text }]}>{c.label}</Text>
          </Pressable>
        );
      });
  if (wrap) return <View style={[s.row, s.wrap]} accessibilityLabel={label}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} accessibilityLabel={label}>
      {chips}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: 8, paddingVertical: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1 },
  text: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
});
