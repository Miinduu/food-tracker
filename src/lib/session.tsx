import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { parseAuthLink } from '@/lib/auth-link';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type SessionState = {
  session: Session | null;
  /** True until the stored session (if any) has been read. */
  loading: boolean;
  /** Why the last sign-in link that opened the app didn't sign in, if it didn't. */
  linkError: string | null;
};

const SessionContext = createContext<SessionState>({
  session: null,
  loading: true,
  linkError: null,
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<{ session: Session | null; loading: boolean }>({
    session: null,
    loading: isSupabaseConfigured,
  });
  const [linkSessionError, setLinkSessionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Fires INITIAL_SESSION right away with the stored session, then on every change.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth({ session, loading: false });
    });
    return () => subscription.unsubscribe();
  }, []);

  // Sign-in links open the app with the session in the URL. On web, supabase-js
  // reads it from the page address itself (detectSessionInUrl); on Android the
  // link arrives as foodtracker://sign-in#access_token=... and is handled here.
  const url = Linking.useURL();
  const link = useMemo(() => (url ? parseAuthLink(url) : null), [url]);

  useEffect(() => {
    if (Platform.OS === 'web' || link?.kind !== 'session') return;
    supabase.auth
      .setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
      .then(({ error }) => setLinkSessionError(error ? error.message : null));
  }, [link]);

  const userId = auth.session?.user.id;
  useEffect(() => {
    if (!userId) return;
    // The server sends reminders in the user's local time, so keep the profile's
    // time zone in step with the device.
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    supabase
      .from('profiles')
      .update({ timezone })
      .eq('user_id', userId)
      .then(({ error }) => {
        if (error) console.warn('Could not save time zone:', error.message);
      });
  }, [userId]);

  const value: SessionState = {
    ...auth,
    linkError: link?.kind === 'error' ? link.message : linkSessionError,
  };
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  return use(SessionContext);
}
