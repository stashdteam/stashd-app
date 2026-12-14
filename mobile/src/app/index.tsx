import { Empty, Screen } from '@/components/screen';

// Stash: boards, To buy / Bought and the photo grid come next.
export default function StashScreen() {
  return (
    <Screen>
      <Empty title="Your stash is empty" text="Spot something you like? Tap Add and paste the link." />
    </Screen>
  );
}
