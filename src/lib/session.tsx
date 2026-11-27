import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type SessionState = {
  session: Session | null;
  /** True until the stored session (if any) has been read. */
  loading: boolean;
};

const SessionContext = createContext<SessionState>({ session: null, loading: true });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({
    session: null,
    loading: isSupabaseConfigured,
  });

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Fires INITIAL_SESSION right away with the stored session, then on every change.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, loading: false });
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = state.session?.user.id;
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

  return <SessionContext value={state}>{children}</SessionContext>;
}

export function useSession() {
  return use(SessionContext);
}
