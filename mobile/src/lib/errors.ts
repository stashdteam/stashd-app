import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * App error log (supabase/021_app_errors.sql). Errors are kept on the phone first (so one that closes the
 * app is still sent next time it opens), then sent to app_errors when signed in. Only the message, the
 * code location, the screen, the build and the phone model: never items, notes or links.
 */
const KEY = 'stashd.errors';
type Rec = { message: string; stack: string; screen: string; fatal: boolean; at: string };
let screen = '';
let sending = false;

/** The screen on show (set by the root layout), saved with each error. */
export function setErrorScreen(path: string) { screen = path.slice(0, 200); }

export async function logError(e: unknown, fatal = false) {
  try {
    const err = e instanceof Error ? e : new Error(String(e));
    const rec: Rec = { message: (err.name + ': ' + err.message).slice(0, 500), stack: String(err.stack || '').slice(0, 4000), screen, fatal, at: new Date().toISOString() };
    const list: Rec[] = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    // The same error over and over (e.g. in a loop) is kept once.
    if (!list.some((r) => r.message === rec.message && r.screen === rec.screen)) list.push(rec);
    await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-20)));
    if (!fatal) sendErrors();
  } catch { /* the error log must never cause an error itself */ }
}

/** Send the saved errors (called on start and after each new one). */
export async function sendErrors() {
  if (sending) return;
  sending = true;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const list: Rec[] = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    if (!list.length) return;
    const version = (Application.nativeApplicationVersion || '') + (Application.nativeBuildVersion ? ' (' + Application.nativeBuildVersion + ')' : '');
    const rows = list.map((r) => ({
      message: r.message, stack: r.stack, screen: r.screen, fatal: r.fatal, app_version: version.slice(0, 40),
      os: (Platform.OS + ' ' + (Device.osVersion || '')).slice(0, 60), device: (Device.modelName || '').slice(0, 80),
    }));
    const { error } = await supabase.from('app_errors').insert(rows);
    // Sent (or the table isn't set up yet, which won't change by retrying): clear the list.
    if (!error || /relation|does not exist|schema cache/i.test(error.message)) await AsyncStorage.removeItem(KEY);
  } catch { /* try again next time */ } finally { sending = false; }
}

let installed = false;
/** Catch code errors anywhere in the app (and promises nobody handled), and log them. */
export function installErrorLog() {
  if (installed || Platform.OS === 'web') return;
  installed = true;
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (EU) {
    const prev = EU.getGlobalHandler();
    EU.setGlobalHandler((e, fatal) => { logError(e, !!fatal); prev(e, fatal); });
  }
  // A promise that failed with no one handling it: log it (it doesn't close the app).
  const H = (globalThis as { HermesInternal?: { enablePromiseRejectionTracker?: (o: object) => void } }).HermesInternal;
  if (!__DEV__ && H?.enablePromiseRejectionTracker) {
    H.enablePromiseRejectionTracker({ allRejections: true, onUnhandled: (_id: number, e: unknown) => logError(e) });
  }
  sendErrors();
}
