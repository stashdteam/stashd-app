// Push notifications: price drops, rises, restocks and sold-outs found by the hourly check.
// Works only in a real build (TestFlight / Play), not in Expo Go or the simulator.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const KEY = 'stashd:push-token';

// Show the banner even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export type PushState = 'on' | 'off' | 'denied' | 'unsupported';

/** Is push on for this phone? */
export async function pushState(): Promise<PushState> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'off' : 'denied';
  return (await AsyncStorage.getItem(KEY)) ? 'on' : 'off';
}

/** Ask for permission (only when `ask`), get this phone's Expo push token and save it for me. */
export async function enablePush(ask: boolean): Promise<PushState> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Price drops and restocks', importance: Notifications.AndroidImportance.DEFAULT, lightColor: '#7A1F2E',
    });
  }
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && ask && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'off' : 'denied';
  // The EAS project id is added to app.json when the EAS project is set up.
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'unsupported';
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const r = await supabase.rpc('register_push_token', { t: token, p: Platform.OS });
    if (r.error) return 'off';
    await AsyncStorage.setItem(KEY, token);
    return 'on';
  } catch {
    return 'off';
  }
}

/** Stop pushes to this phone (switch off, or before signing out). */
export async function disablePush() {
  const token = await AsyncStorage.getItem(KEY);
  if (token) await supabase.rpc('unregister_push_token', { t: token });
  await AsyncStorage.removeItem(KEY);
}

/** The item a tapped notification points to. */
/** Screen to open for a follow / save / invite push (e.g. "/u/laila.etman" or "/?board=…"). */
export function pathFromResponse(r: Notifications.NotificationResponse | null | undefined) {
  const p = r?.notification.request.content.data?.path;
  return typeof p === 'string' && p.startsWith('/') ? p : null;
}

export function itemFromResponse(r: Notifications.NotificationResponse | null | undefined) {
  const id = r?.notification.request.content.data?.item_id;
  return typeof id === 'string' ? id : null;
}
