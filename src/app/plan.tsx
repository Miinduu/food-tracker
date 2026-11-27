import { ComingSoon, Screen } from '@/components/screen';

export default function PlanScreen() {
  return (
    <Screen title="Plan" subtitle="Your weekly meal slots.">
      <ComingSoon
        items={[
          'Separate workday and weekend schedules',
          'A time and a meal for each slot',
          'Reminders are sent from these slots',
        ]}
      />
    </Screen>
  );
}
