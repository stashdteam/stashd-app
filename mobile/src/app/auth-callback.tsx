import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { finishFromUrl } from '@/lib/oauth';

/** stashd://auth-callback: where Google sign-in returns. Usually handled by the sign-in sheet itself; this catches the rest (e.g. Android). */
export default function AuthCallback() {
  const t = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  useEffect(() => {
    (async () => {
      if (params.code) await finishFromUrl('stashd://auth-callback?code=' + encodeURIComponent(params.code));
      router.replace('/profile');
    })();
  }, [params.code]);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.background }}><ActivityIndicator color={t.accent} /></View>;
}
