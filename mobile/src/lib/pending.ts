import AsyncStorage from '@react-native-async-storage/async-storage';

// A link shared into Stashd while signed out waits here until you sign in.
const KEY = 'stashd:pending-link';
export const savePending = (url: string) => AsyncStorage.setItem(KEY, url).catch(() => {});
export async function takePending() {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v) await AsyncStorage.removeItem(KEY);
    return v || '';
  } catch {
    return '';
  }
}
