import { Button } from '@/components/button';
import { Card, ComingSoon, Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function TodayScreen() {
  const { session } = useSession();

  return (
    <Screen title="Today" subtitle="What to eat next and how the day is going.">
      <ComingSoon
        items={[
          'Calories and protein eaten so far against today’s target',
          'The next planned meal, with Ate it / Ate half / Swapped',
          'Current streak and this week’s score',
        ]}
      />
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          Signed in as {session?.user.email}
        </ThemedText>
        <Button
          title="Sign out"
          variant="secondary"
          // Local scope: sign out on this device only, not on all of them.
          onPress={() => supabase.auth.signOut({ scope: 'local' })}
        />
      </Card>
    </Screen>
  );
}
