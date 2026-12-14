// 文法 Grammar gaps — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function GrammarScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="文法 Grammar gaps" onBack={nav.home} />
      <p className="text-muted">Coming up: find and fill the grammar Duolingo has not covered.</p>
    </Screen>
  );
}
