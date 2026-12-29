import { requireOptionalNativeModule } from 'expo';

/**
 * Stashd's own small native module: wipes everything the app's web views keep (cookies, site storage,
 * cache), i.e. the Shein / Temu sign-ins from Settings > Connected stores. Used on sign out, account
 * delete and when a different Stashd account signs in on the same phone (src/lib/stores.ts).
 * Missing in Expo Go and the web preview: then it does nothing.
 */
const Native = requireOptionalNativeModule<{ clearAll(): Promise<boolean> }>('WebData');

export async function clearWebData(): Promise<boolean> {
  if (!Native) return false;
  try { return await Native.clearAll(); } catch { return false; }
}
