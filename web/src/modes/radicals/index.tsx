// 部首 Radicals — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function RadicalsScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="部首 Radicals" onBack={nav.home} />
      <p className="text-muted">Coming up: the 214 radicals in the order that unlocks the most characters.</p>
    </Screen>
  );
}
