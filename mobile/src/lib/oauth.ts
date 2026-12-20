import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Continue with Apple (iPhone only): Apple's own sheet gives an identity token, Supabase signs in with it.
 * A random nonce ties the token to this sign-in (Apple gets its SHA-256, Supabase the original).
 * Returns '' when it worked or the person cancelled, otherwise a message.
 */
export async function signInWithApple() {
  try {
    const raw = Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
    const c = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!c.identityToken) return 'Apple didn\'t send a sign-in token. Please try again.';
    const r = await supabase.auth.signInWithIdToken({ provider: 'apple', token: c.identityToken, nonce: raw });
    if (r.error) return r.error.message;
    // Apple shares the name only the first time; keep it for "Set up your profile".
    const name = [c.fullName?.givenName, c.fullName?.familyName].filter(Boolean).join(' ');
    if (name) await supabase.auth.updateUser({ data: { full_name: name } });
    return '';
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return '';
    return String((e as Error)?.message || e);
  }
}

export const appleAvailable = () => (Platform.OS === 'ios' ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false));

/**
 * Continue with Google: Google's page opens in a secure in-app browser, then comes back to
 * stashd://auth-callback with the sign-in (a code, or tokens in the link).
 */
export async function signInWithGoogle() {
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return error?.message || 'Couldn\'t open Google sign-in.';
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return '';
  return finishFromUrl(res.url);
}

/** Sign in from the link Supabase sent back. */
export async function finishFromUrl(url: string) {
  const q = new URLSearchParams((url.split('?')[1] || '').split('#')[0]);
  const h = new URLSearchParams(url.split('#')[1] || '');
  const err = q.get('error_description') || h.get('error_description');
  if (err) return err.replace(/\+/g, ' ');
  const code = q.get('code');
  if (code) {
    const r = await supabase.auth.exchangeCodeForSession(code);
    return r.error ? r.error.message : '';
  }
  const access_token = h.get('access_token');
  const refresh_token = h.get('refresh_token');
  if (access_token && refresh_token) {
    const r = await supabase.auth.setSession({ access_token, refresh_token });
    return r.error ? r.error.message : '';
  }
  return 'Google sign-in didn\'t finish. Please try again.';
}
