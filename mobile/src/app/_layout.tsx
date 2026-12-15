import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { PageReaderProvider } from '@/components/page-reader';
import { SetupProfile } from '@/components/setup-profile';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

/** Signed in without a username yet? Ask for it before showing the app. */
function Gate() {
  const { session, profile } = useAuth();
  if (session && profile && !profile.username) return <SetupProfile />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="item/[id]" />
      <Stack.Screen name="board-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="board-share" options={{ presentation: 'modal' }} />
      <Stack.Screen name="b/[id]" />
      <Stack.Screen name="u/[username]" />
      <Stack.Screen name="look/[id]" />
      <Stack.Screen name="follows" />
      <Stack.Screen name="expo-sharing" options={{ animation: 'none' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const c = Colors[dark ? 'dark' : 'light'];
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{ ...base, colors: { ...base.colors, background: c.background, card: c.background, text: c.text, border: c.line, primary: c.accent } }}>
      <AuthProvider>
        <PageReaderProvider>
          <Gate />
        </PageReaderProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
