import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type Step = 'email' | 'code';

function describeError(error: AuthError) {
  if (isAuthRetryableFetchError(error)) {
    return 'Couldn’t reach the server. Check your connection and try again.';
  }
  if (/signups? not allowed/i.test(error.message)) {
    return 'There is no account for this email. Add it in Supabase under Authentication > Users.';
  }
  return error.message;
}

// Sign-in is by a one-time code sent by email, so the email can be opened on
// any device (e.g. the phone) while signing in on another (e.g. the work PC).
export default function SignInScreen() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(address)) {
      setError('Enter your email address.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      // Accounts are created in the Supabase dashboard, not from the app.
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (error) {
      setError(describeError(error));
      return;
    }
    setEmail(address);
    setCode('');
    setStep('code');
  }

  async function verifyCode() {
    const token = code.replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(token)) {
      setError('Enter the code from the email.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    // On success the session listener switches to the app.
    setBusy(false);
    if (error) setError(describeError(error));
  }

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <ThemedView style={styles.panel}>
        <ThemedView style={styles.header}>
          <ThemedText type="subtitle">Food Tracker</ThemedText>
          <ThemedText themeColor="textSecondary">
            {step === 'email'
              ? 'Sign in with a code sent to your email.'
              : `Enter the code sent to ${email}.`}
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
        ) : step === 'email' ? (
          <ThemedView style={styles.form}>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendCode}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              inputMode="email"
              keyboardType="email-address"
              returnKeyType="send"
              autoFocus
            />
            <Button title="Send code" onPress={sendCode} busy={busy} />
          </ThemedView>
        ) : (
          <ThemedView style={styles.form}>
            <TextField
              label="Code"
              value={code}
              onChangeText={setCode}
              onSubmitEditing={verifyCode}
              placeholder="123456"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={10}
              returnKeyType="done"
              autoFocus
            />
            <Button title="Sign in" onPress={verifyCode} busy={busy} />
            <Button title="Send a new code" variant="secondary" onPress={sendCode} disabled={busy} />
            <Button
              title="Use a different email"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setStep('email');
                setError(null);
              }}
            />
          </ThemedView>
        )}

        {error ? (
          <ThemedText type="small" style={styles.error} accessibilityRole="alert">
            {error}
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
