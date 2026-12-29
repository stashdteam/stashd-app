import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Pick a product photo from the library or take one with the camera. Returns a local file
 * already shrunk to 1200 px (fast to upload, sharp enough for the grid), or null if cancelled.
 */
export async function pickPhoto(source: 'library' | 'camera'): Promise<string | null> {
  if (source === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) {
      Alert.alert('Camera is off for Stashd', 'Turn it on in Settings to take product photos.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
      return null;
    }
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: Platform.OS === 'android', aspect: [3, 4] };
  // The photo library picker needs no permission on iPhone (the system shows only what you pick).
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const ctx = ImageManipulator.manipulate(a.uri);
  if ((a.width || 0) > 1200) ctx.resize({ width: 1200 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return out.uri;
}

/** Ask where the photo comes from (Take photo / Choose from library). */
export function choosePhoto(onPicked: (uri: string) => void, onError: (m: string) => void, hasPhoto = false) {
  const go = (s: 'library' | 'camera') => pickPhoto(s).then((u) => u && onPicked(u)).catch(() => onError('Couldn\'t open that photo. Try another one.'));
  Alert.alert(hasPhoto ? 'Change photo' : 'Add a photo', undefined, [
    { text: 'Take photo', onPress: () => go('camera') },
    { text: 'Choose from library', onPress: () => go('library') },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

/** Upload to the "photos" bucket in my own folder; returns the public address. */
export async function uploadPhoto(uid: string, localUri: string) {
  const body = await (await fetch(localUri)).arrayBuffer();
  // Same limit as the website and the photos bucket (022). Photos are already JPEG, shrunk to 1200 px.
  if (body.byteLength > 5242880) throw new Error('That photo is too big (over 5 MB). Try another one.');
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const r = await supabase.storage.from('photos').upload(path, body, { contentType: 'image/jpeg', upsert: false });
  if (r.error) throw r.error;
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

/**
 * Delete every photo I uploaded (my folder in "photos"), before deleting my account. The database can't
 * remove Storage files itself, so this goes through Storage. Same steps as the website's deleteAccount().
 */
export async function deleteMyPhotos(uid: string) {
  const bucket = supabase.storage.from('photos');
  for (let round = 0; round < 50; round++) {
    const l = await bucket.list(uid, { limit: 1000 });
    if (l.error || !l.data?.length) return;
    const r = await bucket.remove(l.data.map((f) => `${uid}/${f.name}`));
    if (r.error) return;
  }
}
