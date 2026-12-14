import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { WEBSITE } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { CURRENCIES, friendly } from '@/lib/validate';

/** Settings: name, currency, privacy, sign out, delete account. */
export default function Settings() {
  const t = useTheme();
  const { session, profile, reloadProfile } = useAuth();
  const cur = useCurrency();
  const [name, setName] = useState(profile?.name || '');
  const [currency, setCurrency] = useState(cur);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Fill the form once the profile has loaded (e.g. opened straight from a link).
  const filled = useRef(!!profile);
  useEffect(() => {
    if (filled.current || !profile) return;
    filled.current = true;
    setName(profile.name || ''); setCurrency(cur);
  }, [profile, cur]);

  async function save() {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return setErr('Add your name.');
    setBusy(true); setErr(''); setMsg('');
    const r = await supabase.from('profiles').update({ name: n, currency }).eq('id', session!.user.id);
    if (!r.error) await supabase.auth.updateUser({ data: { currency } });
    setBusy(false);
    if (r.error) return setErr(friendly(r.error));
    await reloadProfile();
    setMsg('Saved');
  }

  function deleteAccount() {
    Alert.alert('Delete your account?', 'Your boards, items and profile are deleted for good. This can\'t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: async () => {
        const r = await supabase.rpc('delete_my_account');
        if (r.error) return setErr(friendly(r.error));
        await supabase.auth.signOut();
        router.replace('/');
      } },
    ]);
  }

  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.back}>
          <Text style={[s.backText, { color: t.text }]}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>Settings</Text>
        <View style={s.back} />
      </View>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={name} onChangeText={setName} maxLength={50} autoCapitalize="words" />
          <Text style={[s.small, { color: t.muted }]}>Username</Text>
          <Text style={[s.value, { color: t.text }]}>@{profile?.username}</Text>
          <Text style={[s.small, { color: t.muted }]}>Your currency</Text>
          <Chips items={CURRENCIES.map((c) => ({ id: c, label: c }))} value={currency} onChange={setCurrency} label="Your currency" />
          <Text style={[s.help, { color: t.muted }]}>Totals and budgets use this. Other currencies are converted at today's rate.</Text>
          {err ? <Text style={s.err}>{err}</Text> : null}
          {msg ? <Text style={[s.ok, { color: t.text }]}>✓ {msg}</Text> : null}
          <Button title="Save" onPress={save} busy={busy} />

          <View style={[s.section, { borderTopColor: t.line }]}>
            <Text style={[s.small, { color: t.muted }]}>Signed in as</Text>
            <Text style={[s.value, { color: t.text }]}>{session?.user.email}</Text>
            <Button title="Sign out" quiet onPress={() => supabase.auth.signOut().then(() => router.replace('/'))} />
          </View>

          <View style={[s.section, { borderTopColor: t.line }]}>
            <Link label="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(WEBSITE + 'privacy.html')} />
            <Link label="Rates By Exchange Rate API" onPress={() => WebBrowser.openBrowserAsync('https://www.exchangerate-api.com')} />
            <Pressable accessibilityRole="button" onPress={deleteAccount} style={s.link}>
              <Text style={s.danger}>Delete account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={s.link}>
      <Text style={[s.linkText, { color: t.text }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 32, lineHeight: 34 },
  h: { fontFamily: Fonts.serif, fontSize: 20 },
  body: { padding: 18, paddingBottom: 60 },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
  value: { fontSize: 16, marginBottom: 18 },
  help: { fontSize: 13, marginTop: 6, marginBottom: 18 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
  ok: { fontSize: 14, marginBottom: 10 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 28, paddingTop: 18 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, textDecorationLine: 'underline' },
  danger: { color: '#B3261E', fontSize: 15 },
});
