import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { money } from '@/lib/data';

/** Big "X left", thin bar (solid = spent, striped look = planned), one summary line. */
export function BudgetCard({ budget, spent, planned, cur }: { budget: number; spent: number; planned: number; cur: string }) {
  const t = useTheme();
  const left = budget - spent - planned;
  const pct = (n: number) => Math.max(0, Math.min(100, budget > 0 ? (n / budget) * 100 : 0));
  return (
    <View style={s.box} accessible accessibilityLabel={`${money(Math.abs(left), cur, true)} ${left < 0 ? 'over budget' : 'left'}`}>
      <Text style={[s.big, { color: left < 0 ? '#B3261E' : t.text }]}>
        {money(Math.abs(Math.round(left)), cur, true)} {left < 0 ? 'over' : 'left'}
      </Text>
      <View style={[s.bar, { backgroundColor: t.line }]}>
        <View style={{ width: `${pct(spent)}%`, backgroundColor: t.accent }} />
        <View style={{ width: `${pct(planned)}%`, backgroundColor: t.rose, opacity: 0.45 }} />
      </View>
      <Text style={[s.line, { color: t.muted }]}>
        Spent {money(spent, null, true)} · Planned {money(planned, null, true)} · of {money(budget, null, true)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { paddingVertical: 14 },
  big: { fontFamily: Fonts.serif, fontSize: 28 },
  bar: { height: 4, flexDirection: 'row', marginVertical: 10, overflow: 'hidden' },
  line: { fontSize: 11, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
});
