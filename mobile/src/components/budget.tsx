import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { money } from '@/lib/data';

/**
 * Budget card: big "X left" (or "X over"), a bar (solid = spent, light = planned) and a key
 * with the amounts. When over budget the bar is scaled to the total and a line marks the budget.
 */
export function BudgetCard({ budget, spent, planned, cur }: { budget: number; spent: number; planned: number; cur: string }) {
  const t = useTheme();
  const left = budget - spent - planned;
  const over = left < 0;
  const scale = Math.max(budget, spent + planned, 1);
  const w = (n: number) => `${Math.max(0, (n / scale) * 100)}%` as const;
  const red = t.mode === 'dark' ? '#FF8A80' : '#B3261E';
  const m = (n: number) => money(Math.round(n), cur, true);
  return (
    <View
      style={[s.box, { borderColor: t.line }]}
      accessible
      accessibilityLabel={`${m(Math.abs(left))} ${over ? 'over budget' : 'left'}. Spent ${m(spent)}, planned ${m(planned)}, budget ${m(budget)}.`}>
      <Text style={[s.big, { color: over ? red : t.text }]}>
        {m(Math.abs(left))} <Text style={[s.bigWord, { color: over ? red : t.muted }]}>{over ? 'over' : 'left'}</Text>
      </Text>
      <View style={[s.bar, { backgroundColor: t.line }]}>
        <View style={{ width: w(spent), backgroundColor: t.accent }} />
        <View style={{ width: w(planned), backgroundColor: over ? red : t.rose, opacity: 0.4 }} />
        {over ? <View style={[s.mark, { left: w(budget), backgroundColor: t.text }]} /> : null}
      </View>
      <View style={s.keys}>
        <Key color={t.accent} label="Spent" value={m(spent)} />
        <Key color={over ? red : t.rose} faded label="Planned" value={m(planned)} />
        <Key label="Budget" value={m(budget)} />
      </View>
    </View>
  );
}

function Key({ color, faded, label, value }: { color?: string; faded?: boolean; label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={s.key}>
      <View style={s.keyHead}>
        {color ? <View style={[s.swatch, { backgroundColor: color, opacity: faded ? 0.4 : 1 }]} /> : null}
        <Text style={[s.keyLabel, { color: t.muted }]}>{label}</Text>
      </View>
      <Text style={[s.keyValue, { color: t.text }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { paddingTop: 14, paddingBottom: 16, marginBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  big: { fontFamily: Fonts.serif, fontSize: 30 },
  bigWord: { fontFamily: Fonts.serif, fontSize: 20 },
  bar: { height: 6, flexDirection: 'row', marginTop: 12, marginBottom: 12, overflow: 'hidden' },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1 },
  keys: { flexDirection: 'row', gap: 12 },
  key: { flex: 1, gap: 3 },
  keyHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 8, height: 8 },
  keyLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  keyValue: { fontSize: 14, fontWeight: '600' },
});
