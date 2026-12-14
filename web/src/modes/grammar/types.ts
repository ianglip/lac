// What /api/grammar returns (src/worker/modes/grammar.ts).
import type { Exercise, Pack, Sentence, Token } from "../../../../shared/schemas";
import type { Duo, Status, Verdicts } from "./diagnostic";

export type PointSummary = {
  key: string;
  id: number;
  n: number;
  level: number;
  star: boolean;
  stage: number; // 0 level 1 · 1 level 1* · 2 level 2 · 3 level 2*
  zh: string; // official Chinese title
  title: string | null; // English title; null when the notes are not in the database
  duo: Duo | null;
  structure: string | null;
  status: Status | null; // null: never tested, never practised
  tested: boolean;
  due: boolean;
};

export type Overview = {
  points: PointSummary[];
  counts: { solid: number; shaky: number; missing: number; unknown: number; total: number };
  diagnostic: { at: number; runs: number; untested: number } | null;
  due: number;
  nextGaps: string[];
};

export type Rich = Array<string | Token>;

export type PointDetail = {
  key: string;
  id: number;
  zh: string;
  n: number;
  level: number;
  star: boolean;
  title: string;
  duo: Duo;
  structure: string;
  explanation: string;
  rich: { structure: Rich; explanation: Rich } | null;
  sentences: Sentence[];
  practice: number;
};

export type DiagBankPoint = {
  key: string;
  id: number;
  n: number;
  stage: number;
  duo: Duo;
  title: string;
  probes: Exercise[];
};
export type DiagBank = { points: DiagBankPoint[]; prior: Verdicts | null };

export type LessonReply = { empty?: true; pack?: Pack; keys?: string[]; titles?: string[] };

export const STAGE_LABEL = ["Level 1", "Level 1*", "Level 2", "Level 2*"];

export const STATUS_LABEL: Record<Status, string> = { solid: "Solid", shaky: "Shaky", missing: "Missing" };
/** Tailwind classes per status: the dot / bar segment, and the text. */
export const STATUS_BG: Record<Status | "unknown", string> = {
  solid: "bg-green",
  shaky: "bg-gold",
  missing: "bg-red",
  unknown: "bg-line",
};
export const STATUS_TEXT: Record<Status | "unknown", string> = {
  solid: "text-green",
  shaky: "text-gold",
  missing: "text-red",
  unknown: "text-muted",
};
