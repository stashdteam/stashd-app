import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

/** Page pushed on top of the tabs: ‹ back on the left, optional thing on the right. */
export function BackBar({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const t = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={s.back} hitSlop={8}>
          <Text style={[s.backText, { color: t.text }]}>‹</Text>
        </Pressable>
        {right ? <View style={s.right}>{right}</View> : null}
      </View>
      <View style={s.fill}>{children}</View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 32, lineHeight: 34 },
  right: { paddingRight: 8 },
});
