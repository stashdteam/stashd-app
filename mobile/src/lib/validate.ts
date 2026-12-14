// Same sign-up rules as the website (app.js), so both apps accept the same passwords.
export const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const COMMON_PW = ['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123', 'qwertyuiop',
  '11111111', '00000000', 'abc12345', 'abcd1234', 'iloveyou', 'iloveyou1', 'letmein1', 'welcome1', 'admin123', 'football1',
  'princess1', 'sunshine1', 'monkey123', '1q2w3e4r', 'q1w2e3r4', 'passw0rd', 'p@ssw0rd', 'stashd123', 'stashd2026',
  'egypt123', 'cairo123', 'shopping1'];

export function pwChecks(pw: string, email: string) {
  const low = pw.toLowerCase();
  const local = (email.split('@')[0] || '').toLowerCase();
  return {
    len: pw.length >= 8 && pw.length <= 72,
    mix: /[a-z]/i.test(pw) && /\d/.test(pw),
    safe: pw.length > 0 && !COMMON_PW.includes(low) && !(local.length >= 3 && low.includes(local)) && !/^(.)\1+$/.test(pw),
  };
}

/** Suggested currency for a new account, from the phone's time zone. */
export function defaultCurrency() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  const TZ: Record<string, string> = { 'Africa/Cairo': 'EGP', 'Europe/London': 'GBP', 'Asia/Dubai': 'AED',
    'Asia/Riyadh': 'SAR', 'Asia/Kuwait': 'KWD', 'Asia/Qatar': 'QAR' };
  if (TZ[tz]) return TZ[tz];
  if (/^Europe\/(Paris|Berlin|Madrid|Rome|Amsterdam|Brussels|Vienna|Dublin|Lisbon|Helsinki|Athens|Luxembourg)$/.test(tz)) return 'EUR';
  return 'USD';
}

/** Plain-language error messages. */
export function friendly(e: unknown) {
  const m = String((e as { message?: string })?.message || e || '');
  if (/invalid login credentials/i.test(m)) return 'That email and password don\'t match.';
  if (/not confirmed/i.test(m)) return 'Please confirm your email first: tap the link we sent you.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  if (/network|fetch/i.test(m)) return 'No connection. Check your internet and try again.';
  return m || 'Something went wrong. Please try again.';
}
