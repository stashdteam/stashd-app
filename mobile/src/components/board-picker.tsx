import { StyleSheet, Text, View } from 'react-native';

import { Chips } from '@/components/chips';
import { Field } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { NEW_BOARD } from '@/lib/boards';

/** Board chips + "+ New board" (with a name field). There is no "no board" choice. */
export function BoardPicker({ boards, value, onChange, newName, onNewName, label = 'Board' }: {
  boards: { id: string; label: string; dashed?: boolean }[];
  value: string;
  onChange: (v: string) => void;
  newName: string;
  onNewName: (v: string) => void;
  label?: string;
}) {
  const t = useTheme();
  return (
    <View>
      <Text style={[s.small, { color: t.muted }]}>{label}</Text>
      <Chips items={[...boards, { id: NEW_BOARD, label: '+ New board', dashed: true }]} value={value} onChange={onChange} label={label} />
      {value === NEW_BOARD ? (
        <View style={{ marginTop: 12 }}>
          <Field label="New board name" value={newName} onChangeText={onNewName} maxLength={60} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
});
