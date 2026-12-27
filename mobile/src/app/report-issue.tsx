import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePageReport } from '@/components/page-reader';
import { Button, Field } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { money } from '@/lib/data';
import { decodePageReport, PROBLEMS, sendIssue, takeIssueDraft, type Problem } from '@/lib/issues';
import { friendly } from '@/lib/validate';

/**
 * "Something wrong?": anyone can tell the Stashd team that a price, photo, name or stock is wrong.
 * On the phone it also adds a page report (what the store page shows) automatically, so nobody has
 * to copy or paste anything. Same form and words as the website (openIssue() in app.js).
 */
export default function ReportIssue() {
  const t = useTheme();
  const [d] = useState(() => takeIssueDraft());
  const [problems, setProblems] = useState<Problem[]>(d?.problems || []);
  const [expected, setExpected] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const pageReport = usePageReport();
  // Start the page report straight away, while the person fills in the form.
  const page = useRef<Promise<string> | null>(null);
  useEffect(() => {
    if (d?.url && Platform.OS !== 'web') page.current = pageReport(d.url).catch(() => '');
  }, [d?.url, pageReport]);

  if (!d) {
    return (
      <SafeAreaView style={[s.fill, { backgroundColor: t.background }]}>
        <Text style={[s.p, { color: t.text, padding: 18 }]}>Nothing to report here.</Text>
        <Button title="Close" quiet onPress={() => router.back()} />
      </SafeAreaView>
    );
  }
  const r = d.read;
  const toggle = (p: Problem) => setProblems((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));

  async function send() {
    if (!problems.length) return setErr('Pick what looks wrong.');
    setBusy(true); setErr('');
    const pr = page.current ? await page.current : '';
    const res = await sendIssue({ url: d!.url, itemId: d!.itemId, problems, expected, note, read: r, page: decodePageReport(pr) });
    setBusy(false);
    if (res.error) return setErr(friendly(res.error));
    setSent(true);
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.topBtn}>
          <Text style={[s.topText, { color: t.text }]}>{sent ? 'Close' : 'Cancel'}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[s.h, { color: t.text }]}>Something wrong?</Text>
        <View style={s.topBtn} />
      </View>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          {sent ? (
            <View accessibilityLiveRegion="polite">
              <Text style={[s.big, { color: t.text }]}>Thanks, that really helps.</Text>
              <Text style={[s.p, { color: t.muted }]}>
                The Stashd team will look at this store page and fix how Stashd reads it. You can still change the name and price yourself.
              </Text>
              <Button title="Done" onPress={() => router.back()} />
            </View>
          ) : (
            <>
              <Text style={[s.p, { color: t.muted }]}>Tell us what Stashd got wrong on this page. We'll fix it for everyone who shops there.</Text>
              {r ? (
                <View style={[s.saw, { borderColor: t.line }]}>
                  <Text style={[s.label, { color: t.muted }]}>Stashd read</Text>
                  <Text style={[s.sawText, { color: t.text }]} numberOfLines={2}>{r.title || d.url}</Text>
                  <Text style={[s.sawText, { color: t.text }]}>
                    {r.price != null ? money(r.price, r.currency) : 'No price'}
                    {r.was_price != null ? `  (was ${money(r.was_price, r.currency)})` : ''}
                    {`  ·  ${(r.images || []).length || (r.image_url ? 1 : 0)} photo${((r.images || []).length || (r.image_url ? 1 : 0)) === 1 ? '' : 's'}`}
                    {r.sold_out ? '  ·  Sold out' : ''}
                  </Text>
                </View>
              ) : null}
              <Text style={[s.label, { color: t.muted }]}>What looks wrong?</Text>
              <View style={s.chips}>
                {PROBLEMS.map(([id, label]) => {
                  const on = problems.includes(id);
                  return (
                    <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(id)}
                      style={[s.chip, { borderColor: on ? t.text : t.line, backgroundColor: on ? t.text : 'transparent' }]}>
                      <Text style={[s.chipText, { color: on ? t.background : t.text }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {problems.includes('price') || problems.includes('old_price') ? (
                <Field label="What does the store show? (optional)" value={expected} onChangeText={setExpected} maxLength={120}
                  placeholder={r?.currency ? `e.g. ${r.currency} 80, was 139` : 'e.g. AED 80, was 139'} />
              ) : null}
              <Field label="Anything else? (optional)" value={note} onChangeText={setNote} multiline maxLength={1000}
                placeholder="e.g. it only saved 1 of 6 photos" />
              <Text style={[s.small, { color: t.muted }]}>
                {Platform.OS !== 'web' ? 'We also send what this page shows (prices, photos, the page address) so we can see what went wrong. ' : ''}
                Your note goes to the Stashd team only.
              </Text>
              {err ? <Text style={s.err} accessibilityLiveRegion="polite">{err}</Text> : null}
              <Button title={busy ? 'Sending…' : 'Send report'} busy={busy} onPress={send} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
  big: { fontFamily: Fonts.serif, fontSize: 24, marginBottom: 10 },
  p: { fontSize: 15, lineHeight: 21, marginBottom: 16 },
  small: { fontSize: 13, lineHeight: 18, marginBottom: 16 },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 8 },
  saw: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, marginBottom: 18 },
  sawText: { fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  chip: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 14 },
  err: { color: '#B3261E', fontSize: 14, marginBottom: 10 },
});
