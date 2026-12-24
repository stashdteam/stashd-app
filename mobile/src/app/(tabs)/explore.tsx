import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { Empty, Screen } from '@/components/screen';
import { BoardTile, PersonRow, plural, Sec } from '@/components/social-ui';
import { Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { boardLink, popularBoards, searchBoards, searchPeople, type Cover, type Person, type PubBoard } from '@/lib/social';

type Popular = { boards: PubBoard[]; covers: Record<string, Cover>; owners: Record<string, Person> };

/** Explore: search people and public boards; most-saved public boards underneath. */
export default function ExploreScreen() {
  const t = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ people: Person[]; boards: PubBoard[] } | null>(null);
  const [pop, setPop] = useState<Popular | null>(null);
  const [err, setErr] = useState('');
  const seq = useRef(0);

  useFocusEffect(useCallback(() => {
    popularBoards(me).then(setPop).catch(() => { setErr('Couldn\'t load Explore. Check your connection.'); setPop({ boards: [], covers: {}, owners: {} }); });
  }, [me]));

  // Search as you type (after a short pause); stale answers are ignored.
  useEffect(() => {
    const my = ++seq.current;
    if (q.trim().replace(/^@/, '').length < 2) { setFound(null); return; }
    const id = setTimeout(async () => {
      const [people, boards] = await Promise.all([searchPeople(q, me), searchBoards(q)]);
      if (my === seq.current) setFound({ people, boards });
    }, 250);
    return () => clearTimeout(id);
  }, [q, me]);

  const openBoard = (id: string) => router.push({ pathname: '/b/[id]', params: { id } });
  const openUser = (u: string | null) => u && router.push({ pathname: '/u/[username]', params: { username: u } });

  return (
    <Screen title="Explore">
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search people and boards"
        placeholderTextColor={t.muted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Search people and boards"
        style={[s.search, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
      />

      {found ? (
        <View>
          {found.people.length ? <Sec>People</Sec> : null}
          {found.people.map((p) => <PersonRow key={p.id} p={p} onPress={() => openUser(p.username)} />)}
          {found.boards.length ? <Sec>Boards</Sec> : null}
          {found.boards.map((b) => (
            <PersonRow key={b.id} p={{ id: b.id, name: b.name, username: null }} onPress={() => openBoard(b.id)}
              right={<Text style={{ color: t.muted, fontSize: 13 }}>{plural(b.save_count || 0, 'save')}</Text>} />
          ))}
          {!found.people.length && !found.boards.length ? <Text style={[s.none, { color: t.muted }]}>Nothing found for “{q.trim()}”.</Text> : null}
        </View>
      ) : (
        <View>
          <Sec>Popular boards</Sec>
          {err ? <Text style={s.err}>{err}</Text> : null}
          {!pop ? <ActivityIndicator style={{ marginTop: 32 }} color={t.accent} /> : pop.boards.length ? (
            <View style={s.grid}>
              {pop.boards.map((b) => {
                const o = pop.owners[b.user_id];
                const c = pop.covers[b.id];
                const line = [o?.username ? '@' + o.username : '', plural(c?.n || 0, 'item'), b.save_count ? plural(b.save_count, 'save') : '']
                  .filter(Boolean).join(' · ');
                return <View key={b.id} style={s.cell}><BoardTile name={b.name} cover={c} line={line} onPress={() => openBoard(b.id)}
                  onLongPress={() => Share.share({ message: `${b.name} on Stashd: ${boardLink(b)}` }).catch(() => {})} /></View>;
              })}
            </View>
          ) : (
            <View>
              <Empty title="Nothing here yet" text="Public boards from the Stashd community show up here. Make one of yours public to be the first." />
              {me ? <Button quiet title="Choose a board" onPress={() => router.navigate('/')} /> : null}
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  search: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', paddingHorizontal: 6 },
  none: { marginTop: 18, fontSize: 15 },
  err: { color: '#B3261E', marginBottom: 8 },
});
