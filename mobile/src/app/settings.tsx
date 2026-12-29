import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips } from '@/components/chips';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useCurrency } from '@/lib/auth';
import { WEBSITE } from '@/lib/config';
import { blockedPeople, setBlock } from '@/lib/safety';
import { STORES, hostOf, useConnectedStores } from '@/lib/stores';
import { disablePush, enablePush, pushState, type PushState } from '@/lib/push';
import { deleteMyPhotos } from '@/lib/photo';
import { supabase } from '@/lib/supabase';
import { fmtDate, nextUsernameChange, useUsernameCheck } from '@/lib/username';
import { CURRENCIES, cleanUsername, friendly, usernameFormat } from '@/lib/validate';

/** Settings: name, currency, privacy, sign out, delete account. */
export default function Settings() {
  const t = useTheme();
  const { session, profile, reloadProfile } = useAuth();
  const cur = useCurrency();
  const [name, setName] = useState(profile?.name || '');
  const [currency, setCurrency] = useState(cur);
  const [username, setUsername] = useState(profile?.username || '');
  const un = useUsernameCheck(username, profile?.username);
  const lockedUntil = nextUsernameChange(profile?.username_changed_at);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState<PushState>('unsupported');
  useEffect(() => { pushState().then(setPush); }, []);
  async function togglePush(on: boolean) {
    if (!on) { await disablePush(); return setPush('off'); }
    const r = await enablePush(true);
    setPush(r);
    if (r === 'denied') Alert.alert('Notifications are off', 'Turn them on for Stashd in your phone\'s Settings.', [
      { text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
  }
  async function signOut() {
    await disablePush().catch(() => {});
    await supabase.auth.signOut();
    router.replace('/');
  }
  // Fill the form once the profile has loaded (e.g. opened straight from a link).
  const filled = useRef(!!profile);
  useEffect(() => {
    if (filled.current || !profile) return;
    filled.current = true;
    setName(profile.name || ''); setCurrency(cur); setUsername(profile.username || '');
  }, [profile, cur]);

  async function save() {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return setErr('Add your name.');
    const u = cleanUsername(username);
    const changing = !!profile?.username && u !== profile.username;
    if (changing) {
      const f = usernameFormat(u);
      if (f || un.err) return setErr(f || un.err);
      // Rule: one change every 30 days; the old name stays reserved for you for 14 days.
      const ok = await new Promise<boolean>((res) => Alert.alert(
        `Change to @${u}?`,
        `You can't change your username again for 30 days. @${profile!.username} stays reserved for you for 14 days, in case you change your mind.`,
        [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: 'Change', onPress: () => res(true) }],
      ));
      if (!ok) return;
    }
    setBusy(true); setErr(''); setMsg('');
    const r = await supabase.from('profiles').update({ name: n, currency, ...(changing ? { username: u } : {}) }).eq('id', session!.user.id);
    if (!r.error) await supabase.auth.updateUser({ data: { currency } });
    setBusy(false);
    if (r.error) {
      return setErr(/duplicate|unique/i.test(r.error.message) && !/username_held/.test(r.error.message) ? `@${u} was just taken. Try another.` : friendly(r.error));
    }
    await reloadProfile();
    setMsg('Saved');
  }

  function deleteAccount() {
    Alert.alert('Delete your account?', 'Your boards, items and profile are deleted for good. This can\'t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: async () => {
        if (session) await deleteMyPhotos(session.user.id).catch(() => {});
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
          {lockedUntil ? (
            <>
              <Text style={[s.small, { color: t.muted }]}>Username</Text>
              <Text style={[s.value, { color: t.text, marginBottom: 2 }]}>@{profile?.username}</Text>
              <Text style={[s.help, { color: t.muted, marginTop: 0 }]}>You can change it again on {fmtDate(lockedUntil)}.</Text>
            </>
          ) : (
            <>
              <Field
                label="Username"
                value={username}
                onChangeText={(v) => setUsername(v.toLowerCase())}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={20}
                error={un.err}
              />
              <Text style={[s.help, { color: un.ok ? t.text : t.muted, marginTop: -10 }]}>
                {un.ok ? un.ok : 'You can change it once every 30 days.'}
              </Text>
            </>
          )}
          <Text style={[s.small, { color: t.muted }]}>Your currency</Text>
          <Chips items={CURRENCIES.map((c) => ({ id: c, label: c }))} value={currency} onChange={setCurrency} label="Your currency" />
          <Text style={[s.help, { color: t.muted }]}>Totals and budgets use this. Other currencies are converted at today's rate.</Text>
          <Text style={[s.credit, { color: t.muted }]} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync('https://www.exchangerate-api.com', { dismissButtonStyle: 'close' })}>
            Rates by Exchange Rate API
          </Text>
          {err ? <Text style={s.err}>{err}</Text> : null}
          {msg ? <Text style={[s.ok, { color: t.text }]}>{msg}</Text> : null}
          <Button title="Save" onPress={save} busy={busy} />

          <ConnectedStores />

          <View style={[s.section, { borderTopColor: t.line }]}>
            <Text style={[s.small, { color: t.muted }]}>Signed in as</Text>
            <Text style={[s.value, { color: t.text }]}>{session?.user.email}</Text>
            <Button title="Sign out" quiet onPress={signOut} />
          </View>

          <View style={[s.section, { borderTopColor: t.line }]}>
            <View style={s.switchRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[s.value, { color: t.text, marginBottom: 2 }]}>Push notifications</Text>
                <Text style={[s.help, { color: t.muted, marginTop: 0, marginBottom: 0 }]}>
                  {push === 'unsupported' ? 'Available in the App Store / TestFlight version.'
                    : push === 'denied' ? 'Notifications are off for Stashd in your phone\'s Settings.'
                    : 'Price drops and restocks, new followers, saves of your boards and boards shared with you.'}
                </Text>
              </View>
              <Switch value={push === 'on'} disabled={push === 'unsupported'} onValueChange={togglePush} accessibilityLabel="Push notifications"
                trackColor={{ true: t.button }} thumbColor={Platform.OS === 'ios' ? undefined : '#FFFFFF'} />
            </View>
          </View>

          {session ? <Blocked me={session.user.id} /> : null}

          <View style={[s.section, { borderTopColor: t.line }]}>
            <Link label="Help and contact" onPress={() => WebBrowser.openBrowserAsync(WEBSITE + 'support.html', { dismissButtonStyle: 'close' })} />
            <Link label="Reports you sent" onPress={() => router.push('/issues')} />
            <Link label="Terms of use" onPress={() => WebBrowser.openBrowserAsync(WEBSITE + 'terms.html', { dismissButtonStyle: 'close' })} />
            <Link label="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(WEBSITE + 'privacy.html', { dismissButtonStyle: 'close' })} />
            <Pressable accessibilityRole="button" onPress={deleteAccount} style={s.link}>
              <Text style={s.danger}>Delete account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** People I blocked, with Unblock. Hidden when there's no one. */
function Blocked({ me }: { me: string }) {
  const t = useTheme();
  const [people, setPeople] = useState<{ id: string; username: string | null; name: string | null }[]>([]);
  useEffect(() => { blockedPeople(me).then(setPeople); }, [me]);
  if (!people.length) return null;
  return (
    <View style={[s.section, { borderTopColor: t.line }]}>
      <Text style={[s.small, { color: t.muted }]}>Blocked accounts</Text>
      {people.map((p) => (
        <View key={p.id} style={s.switchRow}>
          <Text style={[s.value, { color: t.text, flex: 1, marginBottom: 0 }]}>@{p.username || p.name}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Unblock @${p.username || p.name}`} style={s.link}
            onPress={async () => { if (!(await setBlock(me, p.id, false))) setPeople((x) => x.filter((y) => y.id !== p.id)); }}>
            <Text style={[s.linkText, { color: t.accent }]}>Unblock</Text>
          </Pressable>
        </View>
      ))}
    </View>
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

/** Connected stores: open a store inside Stashd once so the phone reader sees your country / sign-in. */
function ConnectedStores() {
  const t = useTheme();
  const { saved } = useConnectedStores();
  const [adding, setAdding] = useState(false);
  const [site, setSite] = useState('');
  const [siteErr, setSiteErr] = useState('');
  const open = (key: string, name: string, url: string) => router.push({ pathname: '/connect', params: { key, name, url } });
  const extra = Object.keys(saved).filter((k) => k.startsWith('site:'));
  function addSite() {
    const raw = site.trim();
    const h = hostOf(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (!h || !h.includes('.')) { setSiteErr('Type the store\'s web address, like shop.com'); return; }
    setSiteErr(''); setAdding(false); setSite('');
    open('site:' + h, h, 'https://' + h + '/');
  }
  const row = (key: string, name: string, sub: string, url: string, last = false) => {
    const c = saved[key];
    const on = !!c && c.ok !== false;
    const sub2 = !c ? sub : c.ok === false ? 'Not connected yet · tap to try again' : `Connected${c.detail ? ' · ' + c.detail : ''} · tap to change`;
    return (
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${on ? 'Reconnect' : 'Connect'} ${name}`} onPress={() => open(key, name, url)}
        style={[s.storeRow, { borderBottomColor: t.line }, last && { borderBottomWidth: 0 }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[s.storeName, { color: t.text }]}>{name}</Text>
          <Text style={[s.storeSub, { color: t.muted }]}>{sub2}</Text>
        </View>
        <Text style={[s.storeAct, { color: t.accent }]}>{on ? 'Connected' : 'Connect ›'}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.section, { borderTopColor: t.line }]}>
      <Text style={[s.small, { color: t.muted }]}>Connected stores</Text>
      <Text style={[s.help, { color: t.muted, marginTop: 2, marginBottom: 6 }]}>
        Some stores only show your prices once you pick your country or sign in. Do it once here and Stashd reads your prices on this phone.
      </Text>
      {STORES.map((st) => row(st.key, st.name, st.why, st.url))}
      {extra.map((k) => row(k, saved[k].name, '', saved[k].url))}
      {adding ? (
        <View style={{ paddingTop: 10 }}>
          <Field label="Store web address" value={site} onChangeText={setSite} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="shop.com" />
          {siteErr ? <Text style={s.err}>{siteErr}</Text> : null}
          <Button title="Open store" onPress={addSite} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={[s.storeRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[s.storeName, { color: t.text }]}>Another store</Text>
            <Text style={[s.storeSub, { color: t.muted }]}>Any shop that asks you to sign in</Text>
          </View>
          <Text style={[s.storeAct, { color: t.accent }]}>Add ›</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  storeRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  storeName: { fontSize: 16 },
  storeSub: { fontSize: 12, marginTop: 2 },
  storeAct: { fontSize: 12, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 32, lineHeight: 34 },
  h: { fontFamily: Fonts.serif, fontSize: 20 },
  body: { padding: 18, paddingBottom: 60 },
  small: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 4 },
  value: { fontSize: 16, marginBottom: 18 },
  help: { fontSize: 13, marginTop: 6, marginBottom: 18 },
  credit: { fontSize: 11, marginTop: -14, marginBottom: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
  ok: { fontSize: 14, marginBottom: 10 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 28, paddingTop: 18 },
  link: { minHeight: 44, justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  linkText: { fontSize: 15, textDecorationLine: 'underline' },
  danger: { color: '#B3261E', fontSize: 15 },
});
