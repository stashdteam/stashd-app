import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text } from 'react-native';

import { BackBar } from '@/components/back-bar';
import { Empty } from '@/components/screen';
import { PersonRow } from '@/components/social-ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { followList, type Person } from '@/lib/social';
import { friendly } from '@/lib/validate';

/** Followers or Following of one person. */
export default function FollowsPage() {
  const t = useTheme();
  const { id, kind, name } = useLocalSearchParams<{ id: string; kind: 'followers' | 'following'; name?: string }>();
  const [list, setList] = useState<Person[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    followList(id, kind).then(setList).catch((e) => { setErr(friendly(e)); setList([]); });
  }, [id, kind]);
  const followers = kind === 'followers';
  return (
    <BackBar>
      <FlatList
        data={list || []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 48 }}
        ListHeaderComponent={
          <>
            <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>{followers ? 'Followers' : 'Following'}</Text>
            {name ? <Text style={{ color: t.muted, marginBottom: 8 }}>@{name}</Text> : null}
            {err ? <Text style={{ color: '#B3261E' }}>{err}</Text> : null}
            {!list ? <ActivityIndicator style={{ marginTop: 32 }} color={t.accent} /> : null}
          </>
        }
        ListEmptyComponent={list ? <Empty title={followers ? 'No followers yet' : 'Not following anyone yet'} text="" /> : undefined}
        renderItem={({ item }) => <PersonRow p={item} onPress={() => router.push({ pathname: '/u/[username]', params: { username: item.username! } })} />}
      />
    </BackBar>
  );
}

const s = StyleSheet.create({ h: { fontFamily: Fonts.serif, fontSize: 28, marginTop: 14 } });
