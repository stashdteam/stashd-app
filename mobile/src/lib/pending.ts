import AsyncStorage from '@react-native-async-storage/async-storage';

// A link shared into Stashd waits here until the Add screen picks it up (also while signed out).
export type Pending = { url: string; text: string };
const KEY = 'stashd:pending-share';
export const savePending = (p: Pending) => AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => {});
export async function takePending(): Promise<Pending | null> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v) await AsyncStorage.removeItem(KEY);
    return v ? (JSON.parse(v) as Pending) : null;
  } catch {
    return null;
  }
}
