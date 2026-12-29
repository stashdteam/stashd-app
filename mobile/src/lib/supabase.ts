import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { secureStorage } from './secure-storage';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    // Phone: encrypted, key in the keychain (secure-storage.ts). Web preview: the browser's storage.
    storage: Platform.OS === 'web' ? (typeof window === 'undefined' ? undefined : AsyncStorage) : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the login token while the app is open.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
