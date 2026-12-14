// FSRS scheduling wrapper. Mastery state is stored as JSON in D1; these
// helpers are pure so the scheduler is unit-testable without a database.
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  type Card,
} from "ts-fsrs";

const scheduler = fsrs(generatorParameters({ enable_fuzz: false }));

export type MasteryState = {
  card: string; // serialized Card
  dueAt: number; // unix seconds, mirrors card.due for SQL queries
};

function serialize(card: Card): string {
  return JSON.stringify(card);
}

function revive(json: string): Card {
  const raw = JSON.parse(json) as Card & { due: string; last_review?: string };
  return {
    ...raw,
    due: new Date(raw.due),
    last_review: raw.last_review ? new Date(raw.last_review) : undefined,
  };
}

/** How well an answer went. Timed modes derive this from answer speed. */
export type Grade = "again" | "hard" | "good" | "easy";
export const GRADES: readonly Grade[] = ["again", "hard", "good", "easy"];

const RATING = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const;

/** First exposure without grading (teaching cards): schedule as a fresh Good. */
export function initSeen(now: Date): MasteryState {
  return applyReview(null, true, now);
}

/** Apply one graded review. `prev` is the stored card JSON or null on first contact. */
export function applyRating(prev: string | null, grade: Grade, now: Date): MasteryState {
  const card = prev ? revive(prev) : createEmptyCard(now);
  const { card: next } = scheduler.next(card, now, RATING[grade]);
  return { card: serialize(next), dueAt: Math.floor(next.due.getTime() / 1000) };
}

/** Right/wrong review, for exercises that don't time the answer. */
export function applyReview(prev: string | null, correct: boolean, now: Date): MasteryState {
  return applyRating(prev, correct ? "good" : "again", now);
}

/** FSRS state of a stored card: 0 new · 1 learning · 2 review · 3 relearning. */
export function cardState(card: string | null): number {
  if (!card) return 0;
  try {
    return (JSON.parse(card) as { state?: number }).state ?? 0;
  } catch {
    return 0;
  }
}

/** Days until due (negative = overdue), for display/debugging. */
export function daysUntilDue(state: MasteryState, now: Date): number {
  return (state.dueAt * 1000 - now.getTime()) / 86_400_000;
}
