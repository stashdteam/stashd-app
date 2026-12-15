import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { BackBar } from '@/components/back-bar';
import { ProfileView } from '@/components/profile-view';

/** Someone's profile, opened from Explore, a board or a follow list. */
export default function UserPage() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return (
    <BackBar>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 64 }}>
        <ProfileView username={username} />
      </ScrollView>
    </BackBar>
  );
}
