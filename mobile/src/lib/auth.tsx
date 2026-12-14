import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';
import { defaultCurrency } from './validate';

export type Profile = { id: string; username: string | null; name: string | null; currency: string | null; username_changed_at?: string | null };
type Auth = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  /** Re-read my profile (after "Set up your profile" or Settings). */
  reloadProfile: () => Promise<void>;
};
const AuthContext = createContext<Auth>({ session: null, profile: null, loading: true, reloadProfile: async () => {} });

/** Who is signed in (saved on the phone, so it survives restarts) and their profile row. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) return setProfile(null);
    const r = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    setProfile((r.data as Profile | null) ?? { id: s.user.id, username: null, name: null, currency: null });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') loadProfile(s);
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  const reloadProfile = useCallback(() => loadProfile(session), [loadProfile, session]);
  return <AuthContext.Provider value={{ session, profile, loading, reloadProfile }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** My currency for totals and budgets. */
export function useCurrency() {
  const { profile, session } = useAuth();
  return profile?.currency || (session?.user.user_metadata?.currency as string | undefined) || defaultCurrency();
}
