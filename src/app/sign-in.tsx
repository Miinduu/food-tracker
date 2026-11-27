import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

function describeError(error: AuthError) {
  if (isAuthRetryableFetchError(error)) {
    return 'Couldn’t reach the server. Check your connection and try again.';
  }
  if (/signups? not allowed/i.test(error.message)) {
    return 'There is no account for this email. Add it in Supabase under Authentication > Users.';
  }
  return error.message;
}

// Sign-in is by a link sent by email. Opening the link on a device signs in
// that device: on Android the link opens the app (foodtracker://sign-in), on
// a computer it opens the web app in the default browser.
export default function SignInScreen() {
  const { linkError } = useSession();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // An error from an earlier link stops showing once a new link is requested.
  const [linkErrorDismissed, setLinkErrorDismissed] = useState(false);

  async function sendLink() {
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(address)) {
      setError('Enter your email address.');
      return;
    }
    setBusy(true);
    setError(null);
    setLinkErrorDismissed(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: {
        // Accounts are created in the Supabase dashboard, not from the app.
        shouldCreateUser: false,
        // Where the link returns to: foodtracker://sign-in on Android, this
        // site's /sign-in on web. Must be allowed in Supabase's URL settings.
        emailRedirectTo: Linking.createURL('sign-in'),
      },
    });
    setBusy(false);
    if (error) {
      setError(describeError(error));
      return;
    }
    setEmail(address);
    setSentTo(address);
  }

  const shownError = error ?? (linkErrorDismissed ? null : linkError);

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <ThemedView style={styles.panel}>
        <ThemedView style={styles.header}>
          <ThemedText type="subtitle">Food Tracker</ThemedText>
          <ThemedText themeColor="textSecondary">
            {sentTo ? 'Check your email.' : 'Sign in with a link sent to your email.'}
          </ThemedText>
        </ThemedView>

        {!isSupabaseConfigured ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="smallBold">Supabase isn&apos;t set up yet</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Copy .env.example to .env.local, fill in your project URL and publishable key, then
              restart the dev server.
            </ThemedText>
          </ThemedView>
        ) : sentTo ? (
          <ThemedView style={styles.form}>
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">We sent a sign-in link to {sentTo}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {Platform.OS === 'web'
                  ? 'Open it on this computer. It opens Food Tracker in your default browser and signs you in there.'
                  : 'Open it on this phone. It opens Food Tracker and signs you in.'}
              </ThemedText>
            </ThemedView>
            <Button title="Send a new link" onPress={sendLink} busy={busy} />
            <Button
              title="Use a different email"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setSentTo(null);
                setError(null);
              }}
            />
          </ThemedView>
        ) : (
          <ThemedView style={styles.form}>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendLink}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              inputMode="email"
              keyboardType="email-address"
              returnKeyType="send"
              autoFocus
            />
            <Button title="Email me a sign-in link" onPress={sendLink} busy={busy} />
          </ThemedView>
        )}

        {shownError ? (
          <ThemedText type="small" style={styles.error} accessibilityRole="alert">
            {shownError}
          </ThemedText>
        ) : null}
      </ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  panel: {
    width: '100%',
    maxWidth: 420,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.one,
  },
  form: {
    gap: Spacing.three,
  },
  notice: {
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
  error: {
    color: '#D93036',
  },
});
