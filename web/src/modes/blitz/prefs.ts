// Blitz's own preferences, and runs that could not be saved yet (a dead spot on
// the train): they are kept here and posted the next time the screen opens.
import { type FinishBody, isRoundSeconds, type RoundSeconds } from "../../../../shared/blitz";

const KEY = "lac.blitz";
const PENDING = "lac.blitz.pending";

export type Prefs = { seconds: RoundSeconds; speak: boolean };
const DEFAULTS: Prefs = { seconds: 60, speak: true };

export function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    return {
      seconds: isRoundSeconds(raw.seconds) ? raw.seconds : DEFAULTS.seconds,
      speak: typeof raw.speak === "boolean" ? raw.speak : DEFAULTS.speak,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // private mode: the choice just doesn't stick
  }
}

export function pendingRuns(): FinishBody[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING) ?? "[]") as FinishBody[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writePending(list: FinishBody[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(PENDING);
    else localStorage.setItem(PENDING, JSON.stringify(list.slice(-10)));
  } catch {
    // nothing to do
  }
}

export function keepPending(body: FinishBody): void {
  writePending([...pendingRuns().filter((b) => b.key !== body.key), body]);
}

export function dropPending(key: string): void {
  writePending(pendingRuns().filter((b) => b.key !== key));
}

/** A fresh id for a run, so a retried save is recorded once. */
export function runKey(): string {
  const c = globalThis.crypto;
  if (c && "randomUUID" in c) return c.randomUUID();
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}
