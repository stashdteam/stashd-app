import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { markConnected } from '@/lib/stores';

/**
 * Connect a store: the store's own website, inside Stashd. The person picks their country or signs in,
 * then taps Done. Cookies stay in the phone's web storage, which the hidden reader shares.
 */
export default function Connect() {
  const t = useTheme();
  const { key, name, url } = useLocalSearchParams<{ key: string; name: string; url: string }>();
  const [loading, setLoading] = useState(true);
  const safe = /^https:\/\//.test(String(url || '')) ? String(url) : 'about:blank';

  async function done() {
    await markConnected(String(key), String(name), safe);
    router.canGoBack() ? router.back() : router.replace('/settings');
  }

  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.side} hitSlop={8}>
          <Text style={[s.back, { color: t.text }]}>‹</Text>
        </Pressable>
        <Text style={[s.title, { color: t.text }]} numberOfLines={1}>Connect {name}</Text>
        <Pressable accessibilityRole="button" onPress={done} style={s.side} hitSlop={8}>
          <Text style={[s.done, { color: t.accent }]}>Done</Text>
        </Pressable>
      </View>
      <Text style={[s.tip, { color: t.muted, backgroundColor: t.surface, borderBottomColor: t.line }]}>
        Pick your country and currency (and sign in if you like), then tap Done. Your password goes only to {name}.
      </Text>
      <View style={s.fill}>
        <WebView
          source={{ uri: safe }}
          onLoadEnd={() => setLoading(false)}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          originWhitelist={['https://*']}
          setSupportMultipleWindows={false}
        />
        {loading ? <ActivityIndicator style={s.spin} color={t.accent} /> : null}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  side: { minWidth: 64, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 32, lineHeight: 34 },
  title: { flex: 1, textAlign: 'center', fontFamily: Fonts.serif, fontSize: 20 },
  done: { fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  tip: { fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  spin: { position: 'absolute', top: 40, alignSelf: 'center' },
});
