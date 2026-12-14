// Authoring format for the Grammar mode. One PointSrc per TBCL grammar point
// (levels 1–2*), compiled by scripts/build-grammar.ts into
// data/seed/grammar-notes.json.
//
// Chinese is written as space-separated words ("我 昨天 去 了 台北 。").
// Readings, zhuyin and glosses come from the seed lexicon, corrected by the
// table in words.ts; nothing here carries a hand-typed reading.

/** Has Duolingo probably taught this by score 14 (early A1)? */
export type Duo = "met" | "missed";

export type PracticeSrc =
  /** Fill the blank: the one [bracketed] word is blanked; `wrong` are the other options. */
  | { kind: "cloze"; zh: string; en: string; wrong: string[] }
  /** Build the sentence from tiles (punctuation is dropped); `extra` are distractor tiles. */
  | { kind: "order"; zh: string; en: string; extra: string[] }
  /** Choose the Chinese sentence that says `en`. The FIRST option is the right one. */
  | { kind: "pick"; en: string; options: string[]; explain: string }
  /** Choose what a short piece of Chinese (≤ 5 characters) means. The FIRST option is right. */
  | { kind: "means"; zh: string; options: string[]; explain: string }
  /** Build the English from word tiles; `answer` is the one accepted wording. */
  | { kind: "en"; zh: string; answer: string; extra: string[] };

export type PointSrc = {
  /** TBCL number: the point's key is tbcl-<n, 3 digits>. */
  n: number;
  /** English title. */
  title: string;
  duo: Duo;
  /** The pattern as a formula, Chinese words space-separated: "A 比 B + adjective". */
  structure: string;
  /** One or two sentences: when and why it is used. Chinese words space-separated. */
  why: string;
  /** Two or three example sentences: [Chinese, English]. */
  examples: Array<[zh: string, en: string]>;
  /** Graded practice. The first two quick items (cloze / pick / means) double as the diagnostic probes. */
  practice: PracticeSrc[];
};

export const cloze = (zh: string, en: string, wrong: string[]): PracticeSrc => ({ kind: "cloze", zh, en, wrong });
export const order = (zh: string, en: string, extra: string[] = []): PracticeSrc => ({ kind: "order", zh, en, extra });
export const pick = (en: string, options: string[], explain: string): PracticeSrc => ({ kind: "pick", en, options, explain });
export const means = (zh: string, options: string[], explain: string): PracticeSrc => ({ kind: "means", zh, options, explain });
export const en = (zh: string, answer: string, extra: string[] = []): PracticeSrc => ({ kind: "en", zh, answer, extra });
