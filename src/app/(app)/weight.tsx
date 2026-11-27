import { ComingSoon, Screen } from '@/components/screen';

export default function WeightScreen() {
  return (
    <Screen title="Weight" subtitle="Daily weigh-ins and the trend.">
      <ComingSoon
        items={[
          'Log today’s weight',
          'Chart of the 7-day moving average',
          'Weekly gain against the 0.25–0.5% target',
        ]}
      />
    </Screen>
  );
}
