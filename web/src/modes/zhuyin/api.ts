// What the Zhuyin screen asks the worker (/api/zhuyin), and the path it shows.
import type { Exercise, Pack } from "../../../../shared/schemas";
import { ZHUYIN_GROUPS, ZHUYIN_STEP_PASS } from "../../../../shared/zhuyin";
import { api } from "../../api";
import { useSettings } from "../../store";

export type SymbolState = { s: string; id: number; state: number; seen: boolean; due: boolean };
export type WordFace = { t: string; p: string; z: string; g: string };
export type SprintRun = { score: number; answered: number; correct: number; at: number };

export type ZhuyinState = {
  symbols: SymbolState[];
  steps: Record<string, { runs: number; best: number; at: number }>;
  unlocked: boolean;
  sprint: { seconds: number; passCorrect: number; maxWrong: number; runs: number; best: SprintRun | null; last: SprintRun | null };
  tones: Array<{ tone: number; mark: string; key: string; name: string; example: WordFace | null }>;
  rules: Array<{ id: string; title: string; text: string; examples: Array<WordFace & { syl: { z: string; p: string } }> }>;
};

export type SprintDeck = { empty?: true; seconds: number; passCorrect: number; maxWrong: number; questions: Exercise[] };
export type SprintAnswer = { id: string; type: string; itemIds: number[]; correct: boolean; ms: number; syllables: number };
export type SprintResult = {
  correct: number;
  wrong: number;
  answered: number;
  passed: boolean;
  unlocked: boolean;
  newlyUnlocked: boolean;
  best: number;
};

export const loadState = () => api<ZhuyinState>("/api/zhuyin");
export const loadDrill = (step: string) => api<{ empty?: true; pack?: Pack }>(`/api/zhuyin/drill/${step}`);
export const postStep = (step: string, total: number, correct: number) =>
  api<{ passed: boolean }>("/api/zhuyin/step", { method: "POST", body: JSON.stringify({ step, total, correct }) });
export const loadSprint = () => api<SprintDeck>("/api/zhuyin/sprint");
export const postSprint = (ms: number, maxCombo: number, answers: SprintAnswer[]) =>
  api<SprintResult>("/api/zhuyin/sprint", { method: "POST", body: JSON.stringify({ ms, maxCombo, answers }) });

/** A sprint passed on another device unlocks zhuyin-only readings on this one too. */
export async function syncUnlock(): Promise<void> {
  if (useSettings.getState().zhuyinUnlocked) return;
  try {
    const { unlocked } = await api<{ unlocked: boolean }>("/api/zhuyin/unlock");
    if (unlocked && !useSettings.getState().zhuyinUnlocked) useSettings.getState().unlockZhuyin();
  } catch {
    // not signed in yet, or offline: the Zhuyin screen asks again when opened
  }
}

// ---------- the path ----------

export type Step = { id: string; kind: "group" | "extra" | "sprint"; title: string; hint: string; group?: number };

export const STEPS: Step[] = [
  ...ZHUYIN_GROUPS.map((g): Step => ({ id: `g${g.n}`, kind: "group", title: g.title, hint: g.hint, group: g.n })),
  { id: "tones", kind: "extra", title: "Tones", hint: "ˊ ˇ ˋ, the dot ˙, and no mark at all" },
  { id: "rules", kind: "extra", title: "Spelling", hint: "where zhuyin and pinyin part ways" },
  { id: "words", kind: "extra", title: "Read", hint: "real words, in zhuyin only" },
  { id: "keys", kind: "extra", title: "Keys", hint: "pinyin in, zhuyin keys out" },
  { id: "type", kind: "extra", title: "Type", hint: "hear a word, type it" },
  { id: "sprint", kind: "sprint", title: "Sprint", hint: "60 seconds to unlock ㄅㄆㄇ everywhere" },
];

export const groupSymbols = (state: ZhuyinState, n: number): SymbolState[] =>
  state.symbols.filter((_, i) => groupOfIndex(i) === n);

function groupOfIndex(i: number): number {
  let seen = 0;
  for (const g of ZHUYIN_GROUPS) {
    seen += [...g.title].length;
    if (i < seen) return g.n;
  }
  return 0;
}

/** A step is done when a run of it passed, or — for a group — when every symbol is known. */
export function stepDone(state: ZhuyinState, step: Step): boolean {
  if (step.kind === "sprint") return state.unlocked;
  if ((state.steps[step.id]?.best ?? 0) >= ZHUYIN_STEP_PASS) return true;
  return step.kind === "group" && groupSymbols(state, step.group!).every((s) => s.state === 2);
}

export const nextStep = (state: ZhuyinState): Step => STEPS.find((s) => !stepDone(state, s)) ?? STEPS[STEPS.length - 1]!;
