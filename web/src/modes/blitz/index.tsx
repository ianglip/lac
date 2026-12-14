// ⚡ Blitz — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function BlitzScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="⚡ Blitz" onBack={nav.home} />
      <p className="text-muted">Coming up: the vocabulary speedrun.</p>
    </Screen>
  );
}
