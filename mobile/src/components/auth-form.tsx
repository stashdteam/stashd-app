import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Field, Tabs2, type InputRef } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WEBSITE } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { defaultCurrency, EMAIL_RE, friendly, pwChecks } from '@/lib/validate';

type Mode = 'signup' | 'signin';

/** Create account / Sign in, with the same rules as the website. */
export function AuthForm() {
  const t = useTheme();
  const [mode, setMode] = useState<Mode>('signup');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<'' | 'signup' | 'reset'>('');
  const pwRef = useRef<InputRef>(null);

  const up = mode === 'signup';
  const checks = pwChecks(pw, email);
  const cleanEmail = email.trim().toLowerCase();

  async function submit() {
    setErr('');
    if (!EMAIL_RE.test(cleanEmail)) return setErr('Please enter a valid email.');
    if (up && !(checks.len && checks.mix && checks.safe)) return setErr('Your password needs a little more work (see below).');
    if (!up && !pw) return setErr('Please enter your password.');
    setBusy(true);
    try {
      if (up) {
        const r = await supabase.auth.signUp({
          email: cleanEmail,
          password: pw,
          options: { data: { currency: defaultCurrency() }, emailRedirectTo: WEBSITE },
        });
        if (r.error) return setErr(friendly(r.error));
        // Supabase hides whether an email is taken: an existing account comes back with no identities.
        if (r.data.user?.identities?.length === 0) {
          setMode('signin');
          return setErr('There\'s already a Stashd account with this email. Sign in instead.');
        }
        if (!r.data.session) setSent('signup');
      } else {
        const r = await supabase.auth.signInWithPassword({ email: cleanEmail, password: pw });
        if (r.error) setErr(friendly(r.error));
      }
    } catch (e) {
      setErr(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setErr('');
    if (!EMAIL_RE.test(cleanEmail)) return setErr('Type your email above first.');
    setBusy(true);
    const r = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: WEBSITE });
    setBusy(false);
    if (r.error) setErr(friendly(r.error));
    else setSent('reset');
  }

  if (sent) {
    return (
      <View style={s.wrap}>
        <Text style={[s.h, { color: t.text }]}>Check your inbox</Text>
        <Text style={[s.p, { color: t.muted }]}>
          We sent a link to {cleanEmail}. Tap it to {sent === 'reset' ? 'set a new password' : 'confirm your email'}, then come back
          here and sign in.
        </Text>
        <Button title="Back to sign in" quiet onPress={() => { setSent(''); setMode('signin'); setPw(''); }} />
      </View>
    );
  }

  return (
    <View style={s.wrap}>
      <Text style={[s.tag, { color: t.muted }]}>Like it. Stash it. Buy it.</Text>
      <Tabs2<Mode> value={mode} options={[['signup', 'Create account'], ['signin', 'Sign in']]} onChange={(m) => { setMode(m); setErr(''); }} />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => pwRef.current?.focus()}
      />
      <Field
        ref={pwRef}
        label="Password"
        value={pw}
        onChangeText={setPw}
        secureTextEntry
        autoComplete={up ? 'new-password' : 'current-password'}
        textContentType={up ? 'newPassword' : 'password'}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {up && pw.length > 0 ? (
        <View style={s.checks}>
          {([[checks.len, '8 to 72 characters'], [checks.mix, 'Letters and a number'], [checks.safe, 'Not too easy to guess']] as const).map(
            ([ok, label]) => (
              <View key={label} style={s.checkRow} accessible accessibilityLabel={(ok ? 'Done: ' : 'To do: ') + label}>
                <Icon name={ok ? 'check' : 'circle'} size={14} color={ok ? t.text : t.muted} />
                <Text style={[s.check, { color: ok ? t.text : t.muted }]}>{label}</Text>
              </View>
            ),
          )}
        </View>
      ) : null}
      {err ? <Text style={s.err} accessibilityLiveRegion="polite">{err}</Text> : null}
      <Button title={up ? 'Create account' : 'Sign in'} onPress={submit} busy={busy} />
      {!up ? <Button title="Forgot password?" quiet onPress={reset} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingTop: 8 },
  tag: { fontSize: 12, fontWeight: '600', letterSpacing: 1.6, textTransform: 'uppercase', textAlign: 'center', marginBottom: 22 },
  h: { fontFamily: Fonts.serif, fontSize: 26, marginBottom: 10 },
  p: { fontSize: 15, lineHeight: 22, marginBottom: 18 },
  checks: { marginTop: -6, marginBottom: 14, gap: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { fontSize: 14 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
});
