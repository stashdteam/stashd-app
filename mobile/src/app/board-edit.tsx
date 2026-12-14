import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import type { Board } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/validate';

/** Create or edit a board: name, secret, count in my budget, budget amount, delete. */
export default function BoardEdit() {
  const t = useTheme();
  const cur = useCurrency();
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [name, setName] = useState('');
  const [secret, setSecret] = useState(true);
  const [inBudget, setInBudget] = useState(true);
  const [budget, setBudget] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!id);

  useEffect(() => {
    if (!id) return;
    supabase.from('boards').select('id, name, in_budget, budget, visibility').eq('id', id).maybeSingle().then((r) => {
      const b = r.data as Board | null;
      if (b) { setName(b.name); setSecret(b.visibility !== 'public'); setInBudget(b.in_budget); setBudget(b.budget != null ? String(b.budget) : ''); }
      setReady(true);
    });
  }, [id]);

  async function save() {
    const n = name.trim();
    if (!n) return setErr('Give your board a name.');
    const amount = budget.trim() ? Number(budget.replace(/[^\d.]/g, '')) : null;
    if (budget.trim() && (amount == null || Number.isNaN(amount))) return setErr('Budget should be a number.');
    setBusy(true);
    const row = { name: n.slice(0, 60), visibility: secret ? 'private' : 'public', in_budget: inBudget, budget: inBudget ? amount : null };
    const r = id
      ? await supabase.from('boards').update(row).eq('id', id)
      : await supabase.from('boards').insert({ ...row, user_id: session!.user.id });
    setBusy(false);
    if (r.error) return setErr(friendly(r.error));
    router.back();
  }

  function remove() {
    Alert.alert('Delete this board?', 'Its items stay in your stash, under All.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const r = await supabase.from('boards').delete().eq('id', id!);
        if (r.error) setErr(friendly(r.error)); else router.back();
      } },
    ]);
  }

  const row = (label: string, help: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={[s.row, { borderColor: t.line }]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[s.rowLabel, { color: t.text }]}>{label}</Text>
        <Text style={[s.help, { color: t.muted }]}>{help}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: t.button }} thumbColor={Platform.OS === 'ios' ? undefined : '#FFFFFF'} accessibilityLabel={label} />
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.topBtn}>
          <Text style={[s.topText, { color: t.text }]}>Cancel</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>{id ? 'Edit board' : 'New board'}</Text>
        <View style={s.topBtn} />
      </View>
      {ready ? (
        <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
            <Field label="Name" value={name} onChangeText={setName} maxLength={60} placeholder="e.g. Eid outfits" autoFocus={!id} />
            {row('Keep this board secret', secret ? 'Only you (and people you invite) can see it.' : 'Anyone can see it on your profile and in Explore.', secret, setSecret)}
            {row('Count in my budget', 'Include these items in your totals and left to spend.', inBudget, setInBudget)}
            {inBudget ? (
              <Field label={`Budget (${cur}, optional)`} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="e.g. 20000" />
            ) : null}
            {err ? <Text style={s.err}>{err}</Text> : null}
            <Button title={id ? 'Save' : 'Create board'} onPress={save} busy={busy} />
            {id ? (
              <Pressable accessibilityRole="button" onPress={remove} style={s.delete}>
                <Text style={s.deleteText}>Delete board</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  topBtn: { minWidth: 72, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  topText: { fontSize: 15 },
  h: { fontFamily: Fonts.serif, fontSize: 20 },
  body: { padding: 18, paddingBottom: 48 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, marginBottom: 6 },
  rowLabel: { fontSize: 15 },
  help: { fontSize: 13, marginTop: 2 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
  delete: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  deleteText: { color: '#B3261E', fontSize: 14 },
});
