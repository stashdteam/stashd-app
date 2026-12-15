import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AuthForm } from '@/components/auth-form';
import { ProfileView } from '@/components/profile-view';
import { Screen } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

export default function ProfileScreen() {
  const t = useTheme();
  const { session, profile, loading } = useAuth();
  if (loading) return <Screen title="Profile">{null}</Screen>;
  if (!session) return <Screen><AuthForm /></Screen>;
  return (
    <Screen
      title="Profile"
      right={
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={s.settings}>
          <Text style={[s.settingsText, { color: t.accent }]}>Settings</Text>
        </Pressable>
      }>
      {profile?.username ? <ProfileView username={profile.username} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  settings: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  settingsText: { fontSize: 12, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase' },
});
