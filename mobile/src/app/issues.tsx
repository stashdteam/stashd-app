import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { money } from '@/lib/data';
import { PROBLEMS, STATUS } from '@/lib/issues';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

type Issue = {
  id: number; created_at: string; url: string; store: string | null; problems: string[]; expected: string | null; note: string | null;
  read: { title?: string; price?: number; currency?: string; was_price?: number; images?: string[]; sold_out?: boolean } | null;
  page: unknown; device: string | null; status: string; claude_notes: string | null; team_notes: string | null; fixed_in: string | null; item_id: string | null;
  priority?: string; duplicate_of?: number | null; resolved_at?: string | null;
};
type Filter = 'open' | 'fixed' | 'all';
const LABEL = Object.fromEntries(PROBLEMS) as Record<string, string>;

/** Team tracker for "Something wrong?" reports. Same as the website's ?issues=1 page. */
export default function Issues() {
  const t = useTheme();
  const [filter, setFilter] = useState<Filter>('open');
  const [rows, setRows] = useState<Issue[] | null>(null);
  const [team, setTeam] = useState<boolean | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const tm = await supabase.rpc('is_team');
    setTeam(!!tm.data);
    let q = supabase.from('issue_reports').select('*').order('created_at', { ascending: false }).limit(200);
    if (filter === 'open') q = q.in('status', ['new', 'looking', 'need_info']);
    if (filter === 'fixed') q = q.in('status', ['fixed', 'wont_fix']);
    const r = await q;
    // Open first: high priority, then oldest waiting longest (same as the website admin page).
    const list = (r.data || []) as Issue[];
    if (filter === 'open') list.sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high') || a.created_at.localeCompare(b.created_at));
    if (r.error) setErr(friendly(r.error)); else setRows(list);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  async function update(id: number, patch: Partial<Issue>) {
    setRows((x) => x?.map((i) => (i.id === id ? { ...i, ...patch } : i)) ?? x);
    const r = await supabase.from('issue_reports').update(patch).eq('id', id);
    if (r.error) setErr(friendly(r.error));
  }

  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.topBtn}>
          <Text style={[s.topText, { color: t.text }]}>Back</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>{team === false ? 'My reports' : 'Reports'}</Text>
        <View style={s.topBtn} />
      </View>
      {rows == null ? <ActivityIndicator style={{ marginTop: 40 }} color={t.accent} /> : (
        <FlatList
          data={rows}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={s.body}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListHeaderComponent={
            <View style={{ marginBottom: 12 }}>
              <Chips label="Show" value={filter} onChange={setFilter} items={[{ id: 'open', label: 'Open' }, { id: 'fixed', label: 'Done' }, { id: 'all', label: 'All' }]} />
              {err ? <Text style={s.err}>{err}</Text> : null}
            </View>
          }
          ListEmptyComponent={<Text style={[s.p, { color: t.muted }]}>Nothing here. Nice.</Text>}
          renderItem={({ item: i }) => {
            const on = open === i.id;
            return (
              <View style={[s.card, { borderColor: t.line }]}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? null : i.id)} style={{ paddingVertical: 12 }}>
                  <View style={s.rowTop}>
                    <Text style={[s.store, { color: t.muted }]}>#{i.id} · {i.store || 'Store'} · {ageText(i.created_at)}{i.priority === 'high' ? <Text style={{ color: '#B3261E', fontWeight: '600' }}> · High</Text> : null}</Text>
                    <Text style={[s.status, { color: i.status === 'new' ? t.accent : t.muted }]}>{STATUS[i.status]}</Text>
                  </View>
                  <Text style={[s.title, { color: t.text }]} numberOfLines={on ? 3 : 1}>{i.read?.title || i.url}</Text>
                  <Text style={[s.p, { color: t.text, marginBottom: 0 }]}>{i.problems.map((p) => LABEL[p] || p).join(' · ')}</Text>
                </Pressable>
                {on ? (
                  <View style={{ paddingBottom: 14 }}>
                    <Line t={t} k="Stashd read" v={i.read ? `${i.read.price != null ? money(i.read.price, i.read.currency) : 'No price'}${i.read.was_price != null ? ` (was ${money(i.read.was_price, i.read.currency)})` : ''} · ${(i.read.images || []).length} photos${i.read.sold_out ? ' · Sold out' : ''}` : '—'} />
                    {i.expected ? <Line t={t} k="Store shows" v={i.expected} /> : null}
                    {i.note ? <Line t={t} k="Note" v={i.note} /> : null}
                    <Line t={t} k="Details" v={`${i.device || ''}${i.page ? ' · page report attached' : ' · no page report'}`} />
                    {i.duplicate_of ? <Line t={t} k="Same product as" v={'#' + i.duplicate_of} /> : null}
                    {i.fixed_in ? <Line t={t} k="Fixed in" v={i.fixed_in} /> : null}
                    {team ? <Line t={t} k="Claude" v={i.claude_notes || 'Not looked at yet.'} /> : null}
                    <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(i.url, { dismissButtonStyle: 'close' })} style={s.link}>
                      <Text style={[s.linkText, { color: t.accent }]}>Open store page</Text>
                    </Pressable>
                    {team ? (
                      <>
                        <Text style={[s.k, { color: t.muted, marginTop: 8 }]}>Status</Text>
                        <Chips label="Status" value={i.status} onChange={(v) => update(i.id, { status: v })} items={Object.entries(STATUS).map(([id, label]) => ({ id, label }))} />
                        <Text style={[s.k, { color: t.muted, marginTop: 12 }]}>Your notes</Text>
                        <TextInput
                          defaultValue={i.team_notes || ''}
                          onEndEditing={(e) => update(i.id, { team_notes: e.nativeEvent.text })}
                          multiline placeholder="e.g. Claude, try the H&M fix" placeholderTextColor={t.muted}
                          style={[s.input, { color: t.text, borderColor: t.line }]} />
                      </>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

/** "2 h ago", same as the website's ageText(). */
function ageText(iso: string) {
  const h = (Date.now() - new Date(iso).getTime()) / 36e5;
  return h < 1 ? Math.max(1, Math.round(h * 60)) + ' min ago' : h < 48 ? Math.round(h) + ' h ago' : Math.round(h / 24) + ' days ago';
}

function Line({ t, k, v }: { t: ReturnType<typeof useTheme>; k: string; v: string }) {
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={[s.k, { color: t.muted }]}>{k}</Text>
      <Text style={[s.v, { color: t.text }]} selectable>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  topBtn: { minWidth: 72, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  topText: { fontSize: 15 },
  h: { fontFamily: Fonts.serif, fontSize: 20 },
  body: { padding: 18, paddingBottom: 60 },
  card: { borderBottomWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  store: { fontSize: 12, flex: 1 },
  status: { fontSize: 12, fontWeight: '600' },
  title: { fontSize: 15, marginTop: 4, marginBottom: 2 },
  p: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  k: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  v: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, textDecorationLine: 'underline' },
  input: { borderWidth: StyleSheet.hairlineWidth, minHeight: 64, padding: 10, fontSize: 14, marginTop: 6, textAlignVertical: 'top' },
  err: { color: '#B3261E', fontSize: 14, marginTop: 8 },
});
