import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { CURRENCIES, cleanUsername, friendly, suggestUsername, usernameFormat } from '@/lib/validate';

/** "Set up your profile": name, @username and currency, right after the first sign-in. */
export function SetupProfile() {
  const t = useTheme();
  const { session, profile, reloadProfile } = useAuth();
  const startCur = useCurrency();
  const local = (session?.user.email || '').split('@')[0];
  const name0 = profile?.name && profile.name !== local ? profile.name : '';
  const [name, setName] = useState(name0);
  const [username, setUsername] = useState(suggestUsername(name0));
  const [edited, setEdited] = useState(false);
  const [currency, setCurrency] = useState(CURRENCIES.includes(startCur) ? startCur : 'USD');
  const [nameErr, setNameErr] = useState('');
  const [unErr, setUnErr] = useState('');
  const [unOk, setUnOk] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  // Check the username as you type (short pause first).
  useEffect(() => {
    const u = cleanUsername(username);
    const my = ++seq.current;
    setUnOk('');
    const f = usernameFormat(u);
    if (!u) return setUnErr('');
    if (f) return setUnErr(f);
    setUnErr('');
    const tm = setTimeout(async () => {
      const r = await supabase.rpc('username_available', { u });
      if (my !== seq.current || r.error) return;
      if (r.data) setUnOk('@' + u + ' is free');
      else setUnErr('@' + u + ' is taken. Try another.');
    }, 400);
    return () => clearTimeout(tm);
  }, [username]);

  async function save() {
    const n = name.trim().replace(/\s+/g, ' ');
    const u = cleanUsername(username);
    setNameErr(n ? '' : 'Add your name.');
    const f = usernameFormat(u);
    if (f) setUnErr(f);
    if (!n || f || unErr) return;
    setBusy(true);
    const r = await supabase.from('profiles').upsert({ id: session!.user.id, username: u, name: n, currency });
    setBusy(false);
    if (r.error) return setUnErr(/duplicate|unique/i.test(r.error.message) ? '@' + u + ' was just taken. Try another.' : friendly(r.error));
    await reloadProfile();
  }

  return (
    <SafeAreaView style={[s.fill, { backgroundColor: t.background }]}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>Set up your profile</Text>
          <Text style={[s.p, { color: t.muted }]}>Friends find you by your username. You can change it later.</Text>
          <Field
            label="Name"
            value={name}
            onChangeText={(v) => { setName(v); if (!edited) setUsername(suggestUsername(v)); }}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            maxLength={50}
            error={nameErr}
          />
          <Field
            label="Username"
            value={username}
            onChangeText={(v) => { setEdited(true); setUsername(v.toLowerCase()); }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username-new"
            maxLength={20}
            error={unErr}
          />
          <Text style={[s.help, { color: unOk ? t.text : t.muted }]}>{unOk ? '✓ ' + unOk : 'Letters, numbers, dots and underscores.'}</Text>
          <Text style={[s.label, { color: t.muted }]}>Your currency</Text>
          <Chips items={CURRENCIES.map((c) => ({ id: c, label: c }))} value={currency} onChange={setCurrency} label="Your currency" />
          <Text style={[s.help, { color: t.muted, marginBottom: 22 }]}>Totals and budgets use this. Other currencies are converted to it.</Text>
          <Button title="Continue" onPress={save} busy={busy} />
          <View style={{ height: 12 }} />
          <Button title="Sign out" quiet onPress={() => supabase.auth.signOut()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: 18, paddingTop: 32 },
  h: { fontFamily: Fonts.serif, fontSize: 28, marginBottom: 6 },
  p: { fontSize: 15, lineHeight: 21, marginBottom: 24 },
  help: { fontSize: 13, marginTop: -10, marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 6 },
});
