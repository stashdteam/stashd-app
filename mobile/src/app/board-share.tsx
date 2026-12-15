import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { PersonRow, Sec } from '@/components/social-ui';
import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import type { Board } from '@/lib/data';
import { boardLink, boardMembers, followList, searchPeople, shareLink, type Member, type Person } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

type Role = 'editor' | 'viewer';
const ROLES: { id: Role; label: string }[] = [{ id: 'editor', label: 'Can add' }, { id: 'viewer', label: 'View only' }];

/** Share a board I own: send the link, link sharing for secret boards, and collaborators. */
export default function BoardShare() {
  const t = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const { id } = useLocalSearchParams<{ id: string }>();
  const [b, setB] = useState<Board | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [role, setRole] = useState<Role>('editor');
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [suggested, setSuggested] = useState<Person[]>([]);
  const [err, setErr] = useState('');
  const seq = useRef(0);

  const loadMembers = useCallback(async () => setMembers(await boardMembers(id)), [id]);

  useEffect(() => {
    supabase.from('boards').select('id, name, in_budget, budget, visibility, link_token').eq('id', id).maybeSingle()
      .then((r) => setB((r.data as Board) || null));
    loadMembers();
    // People you follow come first in the invite list.
    if (me) followList(me, 'following').then((l) => setSuggested(l.slice(0, 30))).catch(() => {});
  }, [id, me, loadMembers]);

  useEffect(() => {
    const my = ++seq.current;
    if (q.trim().length < 2) { setPeople([]); return; }
    const tm = setTimeout(async () => { const r = await searchPeople(q, me, 20); if (my === seq.current) setPeople(r); }, 250);
    return () => clearTimeout(tm);
  }, [q, me]);

  if (!b) return <SafeAreaView style={[s.fill, { backgroundColor: t.background }]}><ActivityIndicator style={{ marginTop: 48 }} color={t.accent} /></SafeAreaView>;
  const pub = b.visibility === 'public';

  async function setLink(on: boolean) {
    if (!b) return;
    // A random key in the link; switching off makes old links stop working.
    const token = on ? Crypto.randomUUID() : null;
    const r = await supabase.from('boards').update({ link_token: token }).eq('id', b.id);
    if (r.error) return setErr(friendly(r.error));
    setB({ ...b, link_token: token });
  }

  async function invite(p: Person) {
    setErr('');
    const r = await supabase.from('board_members').upsert({ board_id: id, user_id: p.id, role });
    if (r.error) return setErr(friendly(r.error));
    loadMembers();
  }
  async function change(m: Member, next: Role) {
    const r = await supabase.from('board_members').update({ role: next }).eq('board_id', id).eq('user_id', m.user_id);
    if (r.error) return setErr(friendly(r.error));
    loadMembers();
  }
  async function removeMember(m: Member) {
    const r = await supabase.from('board_members').delete().eq('board_id', id).eq('user_id', m.user_id);
    if (r.error) return setErr(friendly(r.error));
    loadMembers();
  }

  const inBoard = new Set(members.map((m) => m.user_id));
  const list = (q.trim().length >= 2 ? people : suggested).filter((p) => !inBoard.has(p.id));
  const help = pub ? 'Anyone can see this board. Only collaborators can add.'
    : b.link_token ? 'Anyone with the link can view it. Only collaborators can add.' : 'Only you and collaborators can open this link.';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <View style={s.topBtn} />
        <Text accessibilityRole="header" style={[s.h, { color: t.text }]} numberOfLines={1}>Share “{b.name}”</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.topBtn}>
          <Text style={[s.topText, { color: t.text }]}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Button title="Send link" onPress={() => shareLink(boardLink(b), `${b.name} on Stashd`)} />
        <Text style={[s.help, { color: t.muted }]}>{help}</Text>
        {!pub ? (
          <View style={[s.row, { borderColor: t.line }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[s.rowLabel, { color: t.text }]}>Anyone with the link can view</Text>
              <Text style={[s.help, { color: t.muted, marginTop: 2 }]}>Turning it off makes old links stop working.</Text>
            </View>
            <Switch value={!!b.link_token} onValueChange={setLink} trackColor={{ true: t.button }} thumbColor={Platform.OS === 'ios' ? undefined : '#FFFFFF'} accessibilityLabel="Anyone with the link can view" />
          </View>
        ) : null}
        {err ? <Text style={s.err}>{err}</Text> : null}

        <Sec>Collaborators</Sec>
        {members.length ? members.map((m) => (
          <View key={m.user_id}>
            <PersonRow p={m.p} right={
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${m.p.name || m.p.username}`} onPress={() => removeMember(m)} style={s.small} hitSlop={6}>
                <Text style={{ color: '#B3261E', fontSize: 13 }}>Remove</Text>
              </Pressable>
            } />
            <View style={s.roleRow}><Chips items={ROLES} value={m.role} onChange={(r) => change(m, r)} label="Access" /></View>
          </View>
        )) : <Text style={{ color: t.muted, fontSize: 14 }}>No one yet. Invite friends to plan together.</Text>}

        <Sec>Invite</Sec>
        <Chips items={ROLES} value={role} onChange={setRole} label="New collaborators can" />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search by name or @username"
          placeholderTextColor={t.muted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search people to invite"
          style={[s.search, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
        />
        {q.trim().length < 2 && list.length ? <Text style={[s.help, { color: t.muted }]}>People you follow</Text> : null}
        {list.map((p) => (
          <PersonRow key={p.id} p={p} right={
            <Pressable accessibilityRole="button" accessibilityLabel={`Invite ${p.name || p.username}`} onPress={() => invite(p)} style={s.small} hitSlop={6}>
              <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' }}>Invite</Text>
            </Pressable>
          } />
        ))}
        {q.trim().length >= 2 && !list.length ? <Text style={{ color: t.muted, marginTop: 8 }}>No one found.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  topBtn: { minWidth: 72, minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 16 },
  topText: { fontSize: 15 },
  h: { fontFamily: Fonts.serif, fontSize: 20, flex: 1, textAlign: 'center' },
  body: { padding: 18, paddingBottom: 48 },
  help: { fontSize: 13, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14 },
  rowLabel: { fontSize: 15 },
  err: { color: '#B3261E', fontSize: 14, marginTop: 10 },
  small: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  roleRow: { paddingLeft: 52, paddingBottom: 8 },
  search: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, fontSize: 16, marginTop: 10 },
});
