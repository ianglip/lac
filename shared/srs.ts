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

/** First exposure without grading (teaching cards): schedule as a fresh Good. */
export function initSeen(now: Date): MasteryState {
  return applyReview(null, true, now);
}

/** Apply one graded review. `prev` is the stored card JSON or null on first contact. */
export function applyReview(prev: string | null, correct: boolean, now: Date): MasteryState {
  const card = prev ? revive(prev) : createEmptyCard(now);
  const rating = correct ? Rating.Good : Rating.Again;
  const { card: next } = scheduler.next(card, now, rating);
  return { card: serialize(next), dueAt: Math.floor(next.due.getTime() / 1000) };
}

/** Days until due (negative = overdue), for display/debugging. */
export function daysUntilDue(state: MasteryState, now: Date): number {
  return (state.dueAt * 1000 - now.getTime()) / 86_400_000;
}
