// Tone names and shapes, shared by the sound cards and the tone drills.
// The colours are the app's Pleco-convention CSS vars (--tone-1…5).
import { parseSyllable } from "../../shared/pinyin";

export type ToneInfo = { n: number; name: string; shape: string; mark: string; zhuyin: string };

export const TONES: ToneInfo[] = [
  { n: 1, name: "1st tone", shape: "high and flat — hold it steady", mark: "ˉ", zhuyin: "(no mark)" },
  { n: 2, name: "2nd tone", shape: "rising — like asking “huh?”", mark: "ˊ", zhuyin: "ˊ" },
  { n: 3, name: "3rd tone", shape: "dips low, then lifts", mark: "ˇ", zhuyin: "ˇ" },
  { n: 4, name: "4th tone", shape: "falls sharply — like a firm “no!”", mark: "ˋ", zhuyin: "ˋ" },
  { n: 5, name: "neutral", shape: "light and quick, no shape", mark: "·", zhuyin: "˙" },
];

export const toneColor = (n: number): string => `var(--tone-${n >= 1 && n <= 5 ? n : 5})`;

/** Tone of a one-syllable pinyin reading, or null when it isn't one syllable. */
export function soleTone(pinyin: string | undefined): ToneInfo | null {
  if (!pinyin) return null;
  const syls = pinyin.trim().split(/\s+/).filter(Boolean);
  if (syls.length !== 1) return null;
  const tone = parseSyllable(syls[0]!)?.tone;
  return tone ? (TONES[tone - 1] ?? null) : null;
}
