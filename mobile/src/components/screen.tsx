import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Page frame: logo header with a hairline under it, then scrollable content. */
export function Screen({ children, title, scroll = true, right }: { children: ReactNode; title?: string; scroll?: boolean; right?: ReactNode }) {
  const t = useTheme();
  const logo = t.mode === 'dark' ? require('@/assets/images/logo-white.png') : require('@/assets/images/logo.png');
  return (
    <SafeAreaView edges={['top']} style={[styles.fill, { backgroundColor: t.background }]}>
      <View style={[styles.header, { borderBottomColor: t.text }]}>
        {title ? (
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>{title}</Text>
        ) : (
          <Image source={logo} style={styles.logo} contentFit="contain" accessibilityLabel="Stashd" />
        )}
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.body} contentInsetAdjustmentBehavior="automatic">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fill}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Centred empty-state message with a serif heading. */
export function Empty({ title, text }: { title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      <Text style={[styles.emptyText, { color: t.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    minHeight: 56,
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logo: { height: 24, width: 106 },
  right: { position: 'absolute', right: 8, top: 0, bottom: 0, justifyContent: 'center' },
  title: { fontFamily: Fonts.serif, fontSize: 26 },
  body: { padding: 18, paddingBottom: Spacing.six },
  empty: { alignItems: 'center', paddingTop: Spacing.six, gap: Spacing.two },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 24, textAlign: 'center' },
  emptyText: { fontSize: 15, lineHeight: 21, textAlign: 'center', maxWidth: 300 },
});
