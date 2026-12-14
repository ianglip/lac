// Lessons — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function LessonsScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="Lessons" onBack={nav.home} />
      <p className="text-muted">Coming up: the authored lesson path and the archive.</p>
    </Screen>
  );
}
