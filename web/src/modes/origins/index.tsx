// 甲骨文 Origins — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function OriginsScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="甲骨文 Origins" onBack={nav.home} />
      <p className="text-muted">Coming up: characters next to their oracle-bone forms.</p>
    </Screen>
  );
}
