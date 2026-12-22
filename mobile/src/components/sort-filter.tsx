import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SORTS, sortLabel, type Sort } from '@/lib/sort';

type Store = { id: string; name: string; n: number };

/** "Sort" and "Store" buttons above the grid. Each opens a short list to pick from. */
export function SortFilter({ sort, onSort, store, onStore, stores }: {
  sort: Sort; onSort: (v: Sort) => void; store: string; onStore: (v: string) => void; stores: Store[];
}) {
  const t = useTheme();
  const [open, setOpen] = useState<'' | 'sort' | 'store'>('');
  const storeName = stores.find((x) => x.id === store)?.name;

  return (
    <View style={[s.bar, { borderBottomColor: t.line }]}>
      <Control icon="sort" label="Sort" value={sortLabel(sort)} onPress={() => setOpen('sort')} />
      <View style={[s.divider, { backgroundColor: t.line }]} />
      <Control icon="filter" label="Store" value={storeName || 'All stores'} active={!!storeName} onPress={() => setOpen('store')} />

      <Sheet visible={open === 'sort'} title="Sort by" onClose={() => setOpen('')}>
        {SORTS.map(([v, label]) => (
          <Option key={v} label={label} on={v === sort} onPress={() => { onSort(v); setOpen(''); }} />
        ))}
      </Sheet>
      <Sheet visible={open === 'store'} title="Store" onClose={() => setOpen('')}>
        <Option label="All stores" on={!store} onPress={() => { onStore(''); setOpen(''); }} />
        {stores.map((x) => (
          <Option key={x.id} label={x.name} count={x.n} on={x.id === store} onPress={() => { onStore(x.id); setOpen(''); }} />
        ))}
        {!stores.length ? <Text style={[s.none, { color: t.muted }]}>No store names on these items yet.</Text> : null}
      </Sheet>
    </View>
  );
}

function Control({ icon, label, value, active, onPress }: { icon: IconName; label: string; value: string; active?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityHint="Opens a list to choose from"
      onPress={onPress} style={s.control} hitSlop={4}>
      <Icon name={icon} size={15} color={active ? t.accent : t.muted} />
      <Text numberOfLines={1} style={[s.value, { color: active ? t.accent : t.text }]}>{value}</Text>
      <Icon name="chevron" size={12} color={t.muted} />
    </Pressable>
  );
}

export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={s.scrim} onPress={onClose} />
      <View style={[s.sheet, { backgroundColor: t.background, borderTopColor: t.line, paddingBottom: insets.bottom + 8 }]}>
        <View style={[s.sheetHead, { borderBottomColor: t.line }]}>
          <Text style={[s.sheetTitle, { color: t.text }]} accessibilityRole="header">{title}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={s.done} hitSlop={6}>
            <Text style={[s.doneText, { color: t.accent }]}>Done</Text>
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 420 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function Option({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => [s.option, { borderBottomColor: t.line, backgroundColor: pressed ? t.surface : 'transparent' }]}>
      <Text numberOfLines={1} style={[s.optionText, { color: t.text, fontWeight: on ? '700' : '400' }]}>{label}</Text>
      {count != null ? <Text style={[s.count, { color: t.muted }]}>{count}</Text> : null}
      <View style={s.tick}>{on ? <Icon name="check" size={16} color={t.accent} /> : null}</View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 2 },
  divider: { width: StyleSheet.hairlineWidth, height: 20 },
  control: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 6 },
  value: { fontSize: 13, flexShrink: 1 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopWidth: StyleSheet.hairlineWidth },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { fontFamily: Fonts.serif, fontSize: 20 },
  done: { minHeight: 48, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  optionText: { flex: 1, fontSize: 16 },
  count: { fontSize: 14 },
  tick: { width: 18, alignItems: 'center' },
  none: { padding: 18, fontSize: 14 },
});
