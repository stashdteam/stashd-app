import type { ComponentRef, Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Small uppercase label + text field with a hairline underneath. */
export type InputRef = ComponentRef<typeof TextInput>;
export function Field({ label, error, style, ref, ...rest }: TextInputProps & { label: string; error?: string; ref?: Ref<InputRef> }) {
  const t = useTheme();
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: t.muted }]}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={t.muted}
        style={[s.input, { color: t.text, borderBottomColor: error ? '#B3261E' : t.line }, style]}
        {...rest}
      />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

/** Solid square burgundy button (or an outline one with `quiet`). */
export function Button({ title, onPress, busy, quiet }: { title: string; onPress: () => void; busy?: boolean; quiet?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        quiet ? { borderColor: t.text, borderWidth: StyleSheet.hairlineWidth } : { backgroundColor: t.button },
        pressed && { opacity: 0.8 },
      ]}>
      {busy ? (
        <ActivityIndicator color={quiet ? t.text : t.onAccent} />
      ) : (
        <Text style={[s.btnText, { color: quiet ? t.text : t.onAccent }]}>{title}</Text>
      )}
    </Pressable>
  );
}

/** Two equal underlined tabs, e.g. Create account / Sign in. */
export function Tabs2<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" style={[s.tabs, { borderBottomColor: t.line }]}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(v)}
            style={[s.tab, on && { borderBottomColor: t.accent }]}>
            <Text style={[s.tabText, { color: on ? t.accent : t.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  field: { marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 2 },
  input: { fontSize: 16, minHeight: 44, borderBottomWidth: 1, paddingVertical: 8 },
  error: { color: '#B3261E', fontSize: 13, marginTop: 4 },
  btn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 6 },
  btnText: { fontSize: 13, fontWeight: '600', letterSpacing: 1.6, textTransform: 'uppercase' },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 22 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
});
