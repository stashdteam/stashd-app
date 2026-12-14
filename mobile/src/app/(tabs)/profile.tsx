import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthForm } from '@/components/auth-form';
import { Screen } from '@/components/screen';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

export default function ProfileScreen() {
  const t = useTheme();
  const { session, profile, loading } = useAuth();
  if (loading) return <Screen title="Profile">{null}</Screen>;
  if (!session) return <Screen><AuthForm /></Screen>;
  const initial = (profile?.name || profile?.username || '?').trim().charAt(0).toUpperCase();
  return (
    <Screen
      title="Profile"
      right={
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={s.settings}>
          <Text style={[s.settingsText, { color: t.accent }]}>Settings</Text>
        </Pressable>
      }>
      <View style={s.box}>
        <View style={[s.avatar, { backgroundColor: t.button }]}>
          <Text style={s.avatarText}>{initial}</Text>
        </View>
        <Text style={[s.h, { color: t.text }]}>{profile?.name || 'You'}</Text>
        <Text style={[s.p, { color: t.muted }]}>@{profile?.username}</Text>
        <Text style={[s.soon, { color: t.muted }]}>Public boards, followers and boards shared with you are coming next.</Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', paddingTop: 16 },
  avatar: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  avatarText: { color: '#FFFFFF', fontSize: 34, fontFamily: Fonts.serif },
  h: { fontFamily: Fonts.serif, fontSize: 26 },
  p: { fontSize: 15, marginTop: 2 },
  soon: { fontSize: 14, textAlign: 'center', marginTop: 28, maxWidth: 280, lineHeight: 20 },
  settings: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  settingsText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
});
