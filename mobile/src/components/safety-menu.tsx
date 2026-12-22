import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Option, Sheet } from '@/components/sort-filter';
import { Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { REASONS, report, setBlock, type ReportKind } from '@/lib/safety';

const WORD: Record<ReportKind, string> = { profile: 'profile', board: 'board', item: 'item' };

/** "⋯" button: Report this board / profile / item, and Block @owner. Hidden when signed out or on my own things. */
export function SafetyMenu({ kind, targetId, owner, onBlocked }: {
  kind: ReportKind; targetId: string; owner?: { id: string; username?: string | null } | null; onBlocked?: () => void;
}) {
  const t = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const [open, setOpen] = useState<'' | 'menu' | 'report' | 'done'>('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!me || (owner && owner.id === me)) return null;
  const who = owner?.username ? `@${owner.username}` : 'this person';

  async function send() {
    setBusy(true); setErr('');
    const e = await report(kind, targetId, reason, note);
    setBusy(false);
    if (e) return setErr(/own/.test(e) ? e : 'Couldn\'t send that. Check your connection and try again.');
    setOpen('done'); setReason(''); setNote('');
  }

  function block() {
    setOpen('');
    // Wait for the sheet to slide away: iPhone can't show an alert over a closing sheet.
    setTimeout(() => Alert.alert(`Block ${who}?`,
      'They won\'t be able to follow you or add you to boards, and you won\'t see their profile or boards. They aren\'t told.',
      [{ text: 'Cancel', style: 'cancel' }, {
        text: 'Block', style: 'destructive', onPress: async () => {
          const e = await setBlock(me!, owner!.id, true);
          if (e) return Alert.alert('Couldn\'t block', 'Try again in a moment.');
          Alert.alert(`${who} is blocked`, 'You can unblock them any time in Settings.');
          onBlocked?.();
        },
      }]), 450);
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="More options" accessibilityHint="Report or block"
        onPress={() => setOpen('menu')} style={s.btn} hitSlop={6}>
        <Icon name="more" size={20} color={t.text} />
      </Pressable>

      <Sheet visible={open === 'menu'} title="Options" onClose={() => setOpen('')}>
        <Row icon="flag" label={`Report this ${WORD[kind]}`} onPress={() => setOpen('report')} />
        {owner ? <Row icon="block" label={`Block ${who}`} danger onPress={block} /> : null}
      </Sheet>

      <Sheet visible={open === 'report'} title={`Report this ${WORD[kind]}`} onClose={() => setOpen('')}>
        <Text style={[s.help, { color: t.muted }]}>Why are you reporting it? Only the Stashd team sees reports.</Text>
        {REASONS.map(([v, label]) => <Option key={v} label={label} on={reason === v} onPress={() => { setReason(v); setErr(''); }} />)}
        <View style={s.pad}>
          <TextInput value={note} onChangeText={setNote} maxLength={500} multiline placeholder="Anything else we should know? (optional)"
            placeholderTextColor={t.muted} style={[s.input, { color: t.text, borderColor: t.line }]} accessibilityLabel="Extra details" />
          {err ? <Text style={s.err}>{err}</Text> : null}
          <Button title="Send report" busy={busy} onPress={() => (reason ? send() : setErr('Pick a reason first.'))} />
        </View>
      </Sheet>

      <Sheet visible={open === 'done'} title="Thanks for telling us" onClose={() => setOpen('')}>
        <Text style={[s.help, { color: t.text }]}>We'll look at it within 24 hours and remove anything that breaks our rules.</Text>
        {owner ? <Row icon="block" label={`Also block ${who}`} danger onPress={block} /> : null}
      </Sheet>
    </>
  );
}

function Row({ icon, label, danger, onPress }: { icon: 'flag' | 'block'; label: string; danger?: boolean; onPress: () => void }) {
  const t = useTheme();
  const c = danger ? '#B3261E' : t.text;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [s.row, { borderBottomColor: t.line, backgroundColor: pressed ? t.surface : 'transparent' }]}>
      <Icon name={icon} size={18} color={c} />
      <Text style={[s.rowText, { color: c }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { fontSize: 16 },
  help: { fontSize: 14, lineHeight: 20, paddingHorizontal: 18, paddingVertical: 12 },
  pad: { padding: 18, gap: 10 },
  input: { borderWidth: StyleSheet.hairlineWidth, minHeight: 70, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  err: { color: '#B3261E' },
});
