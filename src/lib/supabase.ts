// Provides `localStorage` on Android (backed by SQLite); does nothing on web,
// where the browser's own localStorage is used.
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until .env.local has the Supabase URL and publishable key (see .env.example). */
export const isSupabaseConfigured = Boolean(url && publishableKey);

// Placeholder values keep the app running before Supabase is configured;
// the sign-in screen explains what's missing.
export const supabase = createClient(url || 'http://localhost', publishableKey || 'not-configured', {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    // On web, finish signing in when a sign-in link from the email opens the app.
    // Android has no URL to read a session from.
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// On Android, only refresh the session while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
