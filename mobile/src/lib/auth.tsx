import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { forgetStores, setStoreOwner } from './stores';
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
    // Try twice: a brand-new account's profile row can take a moment to appear.
    for (let tries = 0; tries < 3; tries++) {
      const r = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
      if (r.data) return setProfile(r.data as Profile);
      if (!r.error && tries > 0) break;   // really no row yet: set it up from scratch
      await new Promise((ok) => setTimeout(ok, 600));
    }
    setProfile({ id: s.user.id, username: null, name: null, currency: null });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      // Store sign-ins (Connected stores) belong to one Stashd account: see stores.ts.
      if (data.session) setStoreOwner(data.session.user.id).catch(() => {});
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Forget the last account's profile at once, so the app waits for this one.
        setProfile((p) => (p && s && p.id === s.user.id ? p : null));
        // Supabase asks not to call it from inside this callback (it can stall): run it right after.
        setTimeout(() => {
          loadProfile(s);
          if (event === 'SIGNED_OUT') forgetStores().catch(() => {});
          else if (s) setStoreOwner(s.user.id).catch(() => {});
        }, 0);
      }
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
