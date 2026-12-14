import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, Text, View } from 'react-native';

import { AuthForm } from '@/components/auth-form';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  const t = useTheme();
  const { session, loading } = useAuth();
  if (loading) return <Screen title="Profile">{null}</Screen>;
  if (!session) return <Screen><AuthForm /></Screen>;
  return (
    <Screen title="Profile">
      <View style={s.box}>
        <Text style={[s.h, { color: t.text }]}>You're in!</Text>
        <Text style={[s.p, { color: t.muted }]}>Signed in as {session.user.email}</Text>
        <Button title="Sign out" quiet onPress={() => supabase.auth.signOut()} />
        <Text
          accessibilityRole="link"
          onPress={() => WebBrowser.openBrowserAsync('https://www.exchangerate-api.com')}
          style={[s.credit, { color: t.muted }]}>
          Rates By Exchange Rate API
        </Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { paddingTop: 8 },
  h: { fontFamily: Fonts.serif, fontSize: 26, marginBottom: 6 },
  p: { fontSize: 15, marginBottom: 18 },
  credit: { fontSize: 12, textDecorationLine: 'underline', marginTop: 32, alignSelf: 'center', paddingVertical: 12 },
});
