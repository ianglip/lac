// Tone-colored phonetic readings (pinyin or zhuyin), the lac signature.
// In zhuyin mode the pinyin rides underneath; zhuyin-only (unlocked by the
// timed zhuyin sprint) drops it.
import type { ReactNode } from "react";
import { parseSyllable } from "../../shared/pinyin";
import type { Token } from "../../shared/schemas";
import { type PhoneticMode } from "./store";

const TONE_VAR = ["--tone-5", "--tone-1", "--tone-2", "--tone-3", "--tone-4", "--tone-5"];

function toneOfPinyinSyllable(syl: string): number {
  return parseSyllable(syl)?.tone ?? 5;
}

const ZHUYIN_TONE_OF = (syl: string): number => {
  if (syl.startsWith("˙")) return 5;
  if (syl.endsWith("ˊ")) return 2;
  if (syl.endsWith("ˇ")) return 3;
  if (syl.endsWith("ˋ")) return 4;
  return 1;
};

function ColoredLine({ text, zhuyin }: { text: string; zhuyin: boolean }): ReactNode {
  const syls = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {syls.map((s, i) => (
        <span
          key={i}
          style={{
            color: `var(${TONE_VAR[zhuyin ? ZHUYIN_TONE_OF(s) : toneOfPinyinSyllable(s)] ?? "--tone-5"})`,
          }}
        >
          {s}
          {i < syls.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

/** Render a token's reading with per-syllable tone colors.
 *  `stacked` (default) puts pinyin under zhuyin when in zhuyin mode. */
export function Reading({
  token,
  mode,
  className,
  stacked = true,
}: {
  token: Token;
  mode: PhoneticMode;
  className?: string;
  stacked?: boolean;
}): ReactNode {
  if (mode === "off") return null;
  if (mode === "zhuyin" || mode === "zhuyin-only") {
    // No zhuyin for this token: pinyin is better than no reading at all.
    if (!token.z) {
      return token.p ? (
        <span className={className}>
          <ColoredLine text={token.p} zhuyin={false} />
        </span>
      ) : null;
    }
    if (mode === "zhuyin" && stacked && token.p) {
      return (
        <span className={`inline-flex flex-col items-center leading-tight ${className ?? ""}`}>
          <span>
            <ColoredLine text={token.z} zhuyin />
          </span>
          <span className="text-[0.72em] opacity-75">
            <ColoredLine text={token.p} zhuyin={false} />
          </span>
        </span>
      );
    }
    return (
      <span className={className}>
        <ColoredLine text={token.z} zhuyin />
      </span>
    );
  }
  if (!token.p) return null;
  return (
    <span className={className}>
      <ColoredLine text={token.p} zhuyin={false} />
    </span>
  );
}
