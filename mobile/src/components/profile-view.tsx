import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Empty } from '@/components/screen';
import { Avatar, BoardTile, plural, Sec } from '@/components/social-ui';
import { SafetyMenu } from '@/components/safety-menu';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  boardCovers, boardLink, followCounts, profileLink, setFollow, shareLink, sharedWithMe,
  type Cover, type Person, type PubBoard,
} from '@/lib/social';
import { blockMap, setBlock } from '@/lib/safety';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

type Data = {
  p: Person; blocked?: 'me' | 'them'; counts: { followers: number; following: number }; following: boolean;
  boards: PubBoard[]; shared: PubBoard[]; saved: PubBoard[]; covers: Record<string, Cover>;
};

/** A person's profile. Your own shows every board (secret ones marked), boards shared with you and saved boards. */
export function ProfileView({ username }: { username: string }) {
  const t = useTheme();
  const { session } = useAuth();
  const uid = session?.user.id;
  const [d, setD] = useState<Data | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const pr = await supabase.from('profiles').select('id, username, name').eq('username', username.toLowerCase()).maybeSingle();
    if (pr.error || !pr.data) return setD(null);
    const p = pr.data as Person;
    const me = uid === p.id;
    if (uid && !me) {
      const m = await blockMap(true);
      if (m.has(p.id)) return setD({ p, blocked: m.get(p.id) ? 'me' : 'them', counts: { followers: 0, following: 0 }, following: false, boards: [], shared: [], saved: [], covers: {} });
    }
    const [counts, fol, own, mineShared, sv] = await Promise.all([
      followCounts(p.id),
      uid && !me ? supabase.from('follows').select('follower_id').eq('follower_id', uid).eq('following_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from('boards').select('id, name, user_id, visibility, link_token, created_at').eq('user_id', p.id).order('created_at'),
      uid ? sharedWithMe(uid) : Promise.resolve([] as (PubBoard & { role: string })[]),
      me ? supabase.from('board_saves').select('created_at, b:boards(id, name, user_id, visibility, save_count)').eq('user_id', p.id).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    ]);
    const all = (own.data || []) as PubBoard[];
    const boards = me ? all : all.filter((b) => b.visibility === 'public');
    // On someone else's profile: their secret boards I was invited to.
    const shared = me ? mineShared : mineShared.filter((b) => b.user_id === p.id && b.visibility !== 'public');
    const saved = ((sv.data || []) as unknown as { b: PubBoard | null }[]).map((x) => x.b).filter((b): b is PubBoard => !!b && b.visibility === 'public');
    const covers = await boardCovers([...boards, ...shared, ...saved].map((b) => b.id));
    setD({ p, counts, following: !!fol.data, boards, shared, saved, covers });
  }, [username, uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (d === undefined) return <ActivityIndicator style={{ marginTop: 48 }} color={t.accent} />;
  if (d === null) return <Empty title="No one here" text={`We couldn't find @${username}.`} />;

  const { p } = d;
  const me = uid === p.id;
  if (d.blocked === 'them') return <Empty title="Profile not available" text="This profile isn't available right now." />;
  if (d.blocked === 'me') {
    return (
      <View style={s.top}>
        <Text style={[s.h, { color: t.text }]}>@{p.username}</Text>
        <Text style={[s.note, { color: t.muted, marginBottom: 14 }]}>You blocked this account.</Text>
        <View style={s.actions}><View style={{ flex: 1 }}><Button quiet title="Unblock" busy={busy} onPress={async () => {
          setBusy(true); const e = await setBlock(uid!, p.id, false); setBusy(false);
          if (e) return setErr(friendly(e));
          setD(undefined); load();
        }} /></View></View>
        {err ? <Text style={s.err}>{err}</Text> : null}
      </View>
    );
  }

  async function toggleFollow() {
    if (!uid || !d) return;
    setBusy(true); setErr('');
    const e = await setFollow(uid, p.id, !d.following);
    setBusy(false);
    if (e) return setErr(friendly(e));
    setD({ ...d, following: !d.following, counts: { ...d.counts, followers: d.counts.followers + (d.following ? -1 : 1) } });
  }

  // My own boards open in my stash; everyone else's open as a board page.
  const openMine = (id: string) => router.navigate({ pathname: '/', params: { board: id } });
  const openOther = (id: string) => router.push({ pathname: '/b/[id]', params: { id } });
  const list = (n: number) => router.push({ pathname: '/follows', params: { id: p.id, kind: n ? 'following' : 'followers', name: p.username || '' } });

  // Long press a board: my own opens its Share screen (link + collaborators); others' share the link.
  const shareBoard = (b: PubBoard) => {
    if (uid && b.user_id === uid) router.push({ pathname: '/board-share', params: { id: b.id } });
    else Share.share({ message: `${b.name} on Stashd: ${boardLink(b)}` }).catch(() => {});
  };
  const tiles = (bs: PubBoard[], open: (id: string) => void, tag: (b: PubBoard) => string, line?: (b: PubBoard) => string) => (
    <View style={s.grid}>
      {bs.map((b) => (
        <View key={b.id} style={s.cell}>
          <BoardTile name={b.name} cover={d.covers[b.id]} tag={tag(b)} onPress={() => open(b.id)} onLongPress={() => shareBoard(b)}
            line={line ? line(b) : plural(d.covers[b.id]?.n || 0, 'item')} />
        </View>
      ))}
    </View>
  );

  return (
    <View>
      <View style={s.top}>
        <Avatar p={p} size={84} />
        <Text style={[s.h, { color: t.text }]}>{p.name || p.username}</Text>
        <Text style={[s.user, { color: t.muted }]}>@{p.username}</Text>
        <View style={s.counts}>
          <Pressable accessibilityRole="button" onPress={() => list(0)} style={s.count}>
            <Text style={[s.countText, { color: t.text }]}><Text style={s.b}>{d.counts.followers}</Text> {d.counts.followers === 1 ? 'follower' : 'followers'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => list(1)} style={s.count}>
            <Text style={[s.countText, { color: t.text }]}><Text style={s.b}>{d.counts.following}</Text> following</Text>
          </Pressable>
        </View>
        <View style={s.actions}>
          {me ? (
            <>
              <View style={{ flex: 1 }}><Button quiet title="Edit profile" onPress={() => router.push('/settings')} /></View>
              <View style={{ flex: 1 }}><Button quiet title="Share profile" onPress={() => shareLink(profileLink(p.username!), `${p.name || p.username} on Stashd`)} /></View>
            </>
          ) : uid ? (
            <>
              <View style={{ flex: 1 }}><Button title={d.following ? 'Following' : 'Follow'} quiet={d.following} busy={busy} onPress={toggleFollow} /></View>
              <SafetyMenu kind="profile" targetId={p.id} owner={p} onBlocked={() => { setD(undefined); load(); }} />
            </>
          ) : null}
        </View>
        {err ? <Text style={s.err}>{err}</Text> : null}
      </View>

      <Sec>{me ? 'Your boards' : 'Boards'}</Sec>
      {d.boards.length ? tiles(d.boards, me ? openMine : openOther, (b) => (me && b.visibility !== 'public' ? 'Secret' : ''))
        : <Text style={[s.none, { color: t.muted }]}>{me ? 'No boards yet.' : 'No public boards yet.'}</Text>}
      {me ? <Text style={[s.note, { color: t.muted }]}>Others see only your public boards.</Text> : null}

      {d.shared.length ? <><Sec>Shared with you</Sec>{tiles(d.shared, openMine, () => 'Shared')}</> : null}
      {d.saved.length ? <><Sec>Saved boards</Sec>{tiles(d.saved, openOther, (b) => plural(b.save_count || 0, 'save'))}</> : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: 8 },
  h: { fontFamily: Fonts.serif, fontSize: 26, marginTop: 12 },
  user: { fontSize: 15, marginTop: 2 },
  counts: { flexDirection: 'row', gap: 6, marginTop: 6 },
  count: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  countText: { fontSize: 14 },
  b: { fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', alignItems: 'center' },
  err: { color: '#B3261E', marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', paddingHorizontal: 6 },
  none: { fontSize: 15 },
  note: { fontSize: 13, marginTop: 4 },
});
