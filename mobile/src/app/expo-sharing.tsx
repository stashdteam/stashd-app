import { router } from 'expo-router';
import { useIncomingShare } from 'expo-sharing';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { savePending } from '@/lib/pending';
import { findUrl } from '@/lib/reader';

/**
 * The share menu opens stashd://expo-sharing. Take the shared link (or the link inside
 * shared text, as Instagram, TikTok and store apps send) and hand it to the Add screen.
 */
export default function IncomingShare() {
  const t = useTheme();
  const { sharedPayloads, clearSharedPayloads } = useIncomingShare();

  useEffect(() => {
    if (!sharedPayloads.length) {
      const tm = setTimeout(() => router.replace('/'), 1500);
      return () => clearTimeout(tm);
    }
    // Apps share a URL, text with a link inside, or a photo plus a link. Use the text parts only.
    const parts = sharedPayloads.filter((p) => p.shareType === 'url' || p.shareType === 'text').map((p) => p.value || '');
    const text = parts.join(' ').trim();
    const url = findUrl(text);
    clearSharedPayloads();
    savePending({ url, text }).then(() => router.replace('/add'));
  }, [sharedPayloads, clearSharedPayloads]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.background }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}
