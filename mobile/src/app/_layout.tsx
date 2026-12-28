import { useLastNotificationResponse } from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname, type ErrorBoundaryProps, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { OpenCheck } from '@/components/open-check';
import { PageReaderProvider } from '@/components/page-reader';
import { SetupProfile } from '@/components/setup-profile';
import { ButtonColor, Colors, Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { installErrorLog, logError, setErrorScreen } from '@/lib/errors';
import { enablePush, itemFromResponse, pathFromResponse, pushState } from '@/lib/push';

// Log code errors from the very start (supabase/021_app_errors.sql).
installErrorLog();

/**
 * Shown instead of closing the app when a screen fails to draw. The error is logged for the team;
 * Try again draws the screen again, Go to my stash starts from the home screen.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === 'dark';
  const c = Colors[dark ? 'dark' : 'light'];
  const logged = useRef(false);
  useEffect(() => { if (!logged.current) { logged.current = true; logError(error); } }, [error]);
  return (
    <View style={[styles.err, { backgroundColor: c.background }]}>
      <Text style={[styles.errTitle, { color: c.text }]}>Oops, something went wrong</Text>
      <Text style={[styles.errText, { color: c.muted }]}>We&apos;ve noted it so we can fix it. Your stash is safe.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={[styles.errBtn, { backgroundColor: ButtonColor[dark ? 'dark' : 'light'] }]}>
        <Text style={styles.errBtnText}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => { try { router.replace('/'); } catch {} retry(); }} style={styles.errLink}>
        <Text style={[styles.errLinkText, { color: c.accent }]}>Go to my stash</Text>
      </Pressable>
    </View>
  );
}

/** Remembers the screen on show, so a logged error says where it happened. */
function ScreenTracker() {
  const path = usePathname();
  useEffect(() => { setErrorScreen(path); }, [path]);
  return null;
}

/** Keeps this phone's push token fresh and opens the item when a notification is tapped. */
function PushBridge() {
  const { session } = useAuth();
  const uid = session?.user.id;
  useEffect(() => {
    // Only refresh if notifications are already allowed; asking happens in Settings / Notifications.
    if (uid) pushState().then((s) => { if (s === 'on') enablePush(false); });
  }, [uid]);
  const last = useLastNotificationResponse();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const id = itemFromResponse(last);
    const path = pathFromResponse(last);
    const key = last?.notification.request.identifier;
    if (!uid || (!id && !path) || !key || opened.current === key) return;
    opened.current = key;
    if (id) router.push({ pathname: '/item/[id]', params: { id } });
    else router.push(path as Href);
  }, [last, uid]);
  return null;
}

/** Signed in without a username yet? Ask for it before showing the app. */
function Gate() {
  const { session, profile } = useAuth();
  const t = useTheme();
  // Signed in but the profile isn't loaded yet: wait, never let a new account skip "Set up your profile".
  // The screens stay mounted underneath, so a link that opened the app still lands on the right page.
  const waiting = !!session && (!profile || profile.id !== session.user.id);
  const setup = !!session && !waiting && !!profile && !profile.username;
  return (
    <>
    {Platform.OS !== 'web' ? <ScreenTracker /> : null}
    {Platform.OS !== 'web' ? <PushBridge /> : null}
    {Platform.OS !== 'web' ? <OpenCheck /> : null}
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="item/[id]" />
      <Stack.Screen name="board-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings" />
      <Stack.Screen name="connect" />
      <Stack.Screen name="report-issue" options={{ presentation: 'modal' }} />
      <Stack.Screen name="issues" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="board-share" options={{ presentation: 'modal' }} />
      <Stack.Screen name="b/[id]" />
      <Stack.Screen name="u/[username]" />
      <Stack.Screen name="look/[id]" />
      <Stack.Screen name="i/[id]" options={{ animation: 'none' }} />
      <Stack.Screen name="follows" />
      <Stack.Screen name="expo-sharing" options={{ animation: 'none' }} />
      <Stack.Screen name="auth-callback" options={{ animation: 'none' }} />
    </Stack>
    {waiting || setup ? (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.background, zIndex: 10 }]}>
        {waiting ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={t.accent} /></View> : <SetupProfile />}
      </View>
    ) : null}
    </>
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

const styles = StyleSheet.create({
  err: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  errTitle: { fontFamily: Fonts.serif, fontSize: 24, textAlign: 'center' },
  errText: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  errBtn: { minHeight: 48, minWidth: 200, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 12 },
  errBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  errLink: { minHeight: 44, justifyContent: 'center' },
  errLinkText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
});
