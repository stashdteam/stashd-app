import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './supabase';

/** Every saved item goes on a board. "+ New board" makes one on the spot. */
export const NEW_BOARD = '__new__';
export const FIRST_BOARD_NAME = 'My wishlist';
const KEY = 'stashd:lastBoard';

/** The board used last time, so sharing from another app is one tap. */
export async function lastBoard() {
  try { return (await AsyncStorage.getItem(KEY)) || ''; } catch { return ''; }
}

export function rememberBoard(id: string) {
  AsyncStorage.setItem(KEY, id).catch(() => {});
}

/** Pick last used board if it still exists, else the first one, else "+ New board". */
export function defaultBoard(ids: string[], last: string) {
  return ids.includes(last) ? last : ids[0] || NEW_BOARD;
}

/** The board id to save into, creating the new board when asked. Throws a message on a problem. */
export async function boardFor(uid: string, choice: string, newName: string) {
  if (choice && choice !== NEW_BOARD) return choice;
  const name = newName.trim();
  if (!name) throw new Error('Name your new board.');
  const b = await supabase.from('boards').insert({ name, user_id: uid }).select('id').single();
  if (b.error) throw b.error;
  return b.data.id as string;
}
