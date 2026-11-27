import { ComingSoon, Screen } from '@/components/screen';

export default function MealsScreen() {
  return (
    <Screen title="Meals" subtitle="Your library of go-to meals.">
      <ComingSoon
        items={['Name, calories and protein for each meal', 'Notes, such as how to make it']}
      />
    </Screen>
  );
}
