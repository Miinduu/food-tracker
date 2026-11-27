import { ComingSoon, Screen } from '@/components/screen';

export default function TodayScreen() {
  return (
    <Screen title="Today" subtitle="What to eat next and how the day is going.">
      <ComingSoon
        items={[
          'Calories and protein eaten so far against today’s target',
          'The next planned meal, with Ate it / Ate half / Swapped',
          'Current streak and this week’s score',
        ]}
      />
    </Screen>
  );
}
