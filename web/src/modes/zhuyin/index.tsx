// ㄅㄆㄇ Zhuyin — placeholder screen until the mode is built.
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";

export function ZhuyinScreen({ nav }: ScreenProps) {
  return (
    <Screen>
      <ScreenHeader title="ㄅㄆㄇ Zhuyin" onBack={nav.home} />
      <p className="text-muted">Coming up: the 37 symbols, tones, typing and the timed sprint.</p>
    </Screen>
  );
}
