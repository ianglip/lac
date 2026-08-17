// Tone-colored phonetic readings (pinyin or zhuyin), the lac signature.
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

/** Render a reading string (space-separated syllables) with per-syllable tone colors. */
export function Reading({
  token,
  mode,
  className,
}: {
  token: Token;
  mode: PhoneticMode;
  className?: string;
}): ReactNode {
  if (mode === "off") return null;
  const text = mode === "zhuyin" ? token.z : token.p;
  if (!text) return null;
  const syls = text.split(/\s+/).filter(Boolean);
  return (
    <span className={className}>
      {syls.map((s, i) => {
        const tone = mode === "zhuyin" ? ZHUYIN_TONE_OF(s) : toneOfPinyinSyllable(s);
        return (
          <span key={i} style={{ color: `var(${TONE_VAR[tone] ?? "--tone-5"})` }}>
            {s}
            {i < syls.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
}
