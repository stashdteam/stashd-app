import AsyncStorage from '@react-native-async-storage/async-storage';
import aesjs from 'aes-js';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Where the sign-in (Supabase session) is kept on the phone. The session is encrypted (AES-256) and only
 * the encryption key goes in the iPhone keychain / Android Keystore; the encrypted text stays in normal
 * app storage. This is Supabase's own recommended setup: some iOS versions refuse keychain values over
 * ~2 KB, and a Google sign-in session can be bigger. A fresh key is made on every save.
 * The keychain entry stays on this phone only (not in iCloud backups or other devices).
 */
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const ENC = 'stashd.enc.';   // prefix for the encrypted copy in app storage

// UTF-8 text <-> bytes (aes-js's own helper breaks emoji, e.g. a name with a flower in it).
function toBytes(s: string) {
  const pct = encodeURIComponent(s);
  const out: number[] = [];
  for (let i = 0; i < pct.length; i++) {
    if (pct[i] === '%') { out.push(parseInt(pct.substr(i + 1, 2), 16)); i += 2; } else out.push(pct.charCodeAt(i));
  }
  return Uint8Array.from(out);
}
function fromBytes(b: Uint8Array) {
  let pct = '';
  for (let i = 0; i < b.length; i++) pct += '%' + (b[i] < 16 ? '0' : '') + b[i].toString(16);
  return decodeURIComponent(pct);
}

function encrypt(value: string) {
  const key = getRandomBytes(32);
  const ctr = new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));
  return { key: aesjs.utils.hex.fromBytes(key), data: aesjs.utils.hex.fromBytes(ctr.encrypt(toBytes(value))) };
}

function decrypt(keyHex: string, dataHex: string) {
  const ctr = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(keyHex), new aesjs.Counter(1));
  return fromBytes(ctr.decrypt(aesjs.utils.hex.toBytes(dataHex)));
}

export const secureStorage = {
  async getItem(name: string): Promise<string | null> {
    const data = await AsyncStorage.getItem(ENC + name);
    if (data) {
      const key = await SecureStore.getItemAsync(name, OPTS).catch(() => null);
      if (!key) return null;
      try { return decrypt(key, data); } catch { return null; }
    }
    // Builds before 1 Jan 2027 kept the session as plain text under the same name: move it over once,
    // so nobody gets signed out by the update.
    const old = await AsyncStorage.getItem(name);
    if (old) {
      await secureStorage.setItem(name, old).catch(() => {});
      await AsyncStorage.removeItem(name).catch(() => {});
    }
    return old;
  },
  async setItem(name: string, value: string) {
    const { key, data } = encrypt(value);
    await SecureStore.setItemAsync(name, key, OPTS);
    await AsyncStorage.setItem(ENC + name, data);
  },
  async removeItem(name: string) {
    await AsyncStorage.removeItem(ENC + name).catch(() => {});
    await AsyncStorage.removeItem(name).catch(() => {});
    await SecureStore.deleteItemAsync(name, OPTS).catch(() => {});
  },
};
