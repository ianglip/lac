// 拼字 Build — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function BuildScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="拼字 Build" onBack={nav.home} />
      <p className="text-muted">Coming up: how components make characters and characters make words.</p>
    </Screen>
  );
}
