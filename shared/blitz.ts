// Blitz — the vocabulary speedrun. Pure logic shared by the worker (which
// re-scores a posted run) and the screen (which runs the round): scoring and
// combo, the FSRS grade an answer time earns, and the pacer that decides what
// comes next — due words, new words at a share that follows accuracy, and
// missed cards coming back later in the same run.
import type { Grade } from "./srs";

// ---------- the deck (GET /api/blitz/deck) ----------

export const ROUND_SECONDS = [60, 90, 120] as const;
export type RoundSeconds = (typeof ROUND_SECONDS)[number];
export const isRoundSeconds = (n: unknown): n is RoundSeconds =>
  (ROUND_SECONDS as readonly unknown[]).includes(n);

/** w2m word → meaning · m2w meaning → word · r2w reading → word · s2t simplified → traditional */
export const CARD_TYPES = ["w2m", "m2w", "r2w", "s2t"] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const isCardType = (s: unknown): s is CardType => (CARD_TYPES as readonly unknown[]).includes(s);

/** One question about a word: four option texts (meanings for w2m, words otherwise), one right. */
export type BlitzCard = { type: CardType; options: string[]; answer: number };

export type BlitzWord = {
  id: number;
  t: string; // traditional
  p?: string; // pinyin
  z?: string; // zhuyin
  g: string; // short meaning (what an option shows)
  more?: string; // further senses, for the teach card and the miss reveal
  simp?: string; // simplified form, when it differs
  isNew: boolean; // never met: gets a teach card before it is tested
  /** Teach-card hint: the origin of a one-character word, or what each character of a longer word means. */
  hint?: { origin?: string; oracle?: boolean; parts?: Array<{ c: string; g: string }> };
  cards: BlitzCard[];
};

export type Best = { score: number; correct: number; maxCombo: number; runs: number };
export type Bests = Partial<Record<RoundSeconds, Best>>;

/** The splits board: words known against the word milestones, and the pace toward the next. */
export type Splits = {
  known: number; // words in FSRS Review state
  reached: Array<{ key: string; n: number; label: string; reachedAt: number | null }>;
  next: { key: string; n: number; label: string } | null;
  gained7: number; // words first met in the last 7 days that are now known
  days: number; // days that pace is measured over (1–7)
  activeDays: number; // of them, days with any practice (`daily`)
  perDay: number; // gained7 / days
  etaDays: number | null; // days to the next split at that pace
  today: { cards: number; correct: number; seconds: number; xp: number };
};

export type BlitzDeck = {
  seed: number;
  words: BlitzWord[]; // due words first (most overdue first), then new words in frontier order
  dueCount: number; // words due right now, including any beyond this deck
  bests: Bests;
  splits: Splits;
};

// ---------- a finished run (POST /api/blitz/finish) ----------

export type BlitzAnswer = { id: number; type: CardType; correct: boolean; ms: number };

export type FinishBody = {
  key: string; // made up by the client per run, so a retried post is recorded once
  seconds: RoundSeconds;
  ms: number; // wall time played, teach cards and reveals included
  answers: BlitzAnswer[];
};

export type FinishResult = {
  score: number;
  answered: number;
  correct: number;
  maxCombo: number;
  newWords: number;
  pb: { score: boolean; combo: boolean; correct: boolean };
  bests: Bests;
  milestones: string[]; // milestone keys reached by this run
  splits: Splits;
  duplicate?: boolean; // this key was already recorded
};

// ---------- grade from answer time ----------

/** At or under this, a right answer is "easy". */
export const FAST_MS = 2000;
/** Over this, a right answer is "hard". */
export const SLOW_MS = 5000;

export function gradeFor(correct: boolean, ms: number): Grade {
  if (!correct) return "again";
  if (ms <= FAST_MS) return "easy";
  if (ms <= SLOW_MS) return "good";
  return "hard";
}

// ---------- scoring ----------

export const BASE_POINTS = 100;
export const MAX_SPEED_BONUS = 100;
/** The speed bonus is full at or under this and gone at SLOW_MS. */
export const INSTANT_MS = 600;
export const COMBO_STEP = 5; // every 5 in a row adds 1 to the multiplier
export const MAX_MULTIPLIER = 5;

/** Multiplier for a streak of `combo` right answers, this one included. */
export function comboMultiplier(combo: number): number {
  return Math.min(MAX_MULTIPLIER, 1 + Math.floor(Math.max(0, combo) / COMBO_STEP));
}

export function speedBonus(ms: number): number {
  const t = (SLOW_MS - ms) / (SLOW_MS - INSTANT_MS);
  return Math.round(MAX_SPEED_BONUS * Math.min(1, Math.max(0, t)));
}

export type Score = { score: number; combo: number; maxCombo: number; answered: number; correct: number };
export const ZERO_SCORE: Score = { score: 0, combo: 0, maxCombo: 0, answered: 0, correct: 0 };

/** Points one answer earns given the streak before it. A miss earns nothing. */
export function pointsFor(correct: boolean, ms: number, comboBefore: number): number {
  if (!correct) return 0;
  return (BASE_POINTS + speedBonus(ms)) * comboMultiplier(comboBefore + 1);
}

export function applyAnswer(s: Score, correct: boolean, ms: number): Score {
  const combo = correct ? s.combo + 1 : 0;
  return {
    score: s.score + pointsFor(correct, ms, s.combo),
    combo,
    maxCombo: Math.max(s.maxCombo, combo),
    answered: s.answered + 1,
    correct: s.correct + (correct ? 1 : 0),
  };
}

export function scoreRun(answers: Array<Pick<BlitzAnswer, "correct" | "ms">>): Score {
  return answers.reduce((s, a) => applyAnswer(s, a.correct, a.ms), ZERO_SCORE);
}

// ---------- seeded helpers ----------

/** Deterministic shuffle (same seed → same order); returns a new array. */
export function seededShuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  let h = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The same card with its options in another order (a card that comes back is not answered by position). */
export function reshuffled(card: BlitzCard, seed: number): BlitzCard {
  const order = seededShuffle(
    card.options.map((_, i) => i),
    seed,
  );
  return { type: card.type, options: order.map((i) => card.options[i]!), answer: order.indexOf(card.answer) };
}

// ---------- the pacer: what comes next in a run ----------

/** How many recent answers the new-word share looks at. */
export const ACCURACY_WINDOW = 8;
/** A taught word is first tested after this many other steps. */
export const TEACH_GAP = 1;
/** A missed card comes back after this many other steps. */
export const RETRY_GAP = 2;
/** A new word's second test, and the check after a corrected miss, come this many steps later. */
export const SPACED_GAP = 7;
/** A word is asked at most this often in one run. */
export const MAX_ASKS = 4;

/** Share of steps that may introduce a new word, from accuracy over the last answers. */
export function newShare(recent: readonly boolean[]): number {
  if (recent.length < 3) return 0.3;
  const acc = recent.filter(Boolean).length / recent.length;
  if (acc >= 0.9) return 0.5;
  if (acc >= 0.75) return 0.3;
  if (acc >= 0.6) return 0.15;
  return 0; // struggling: nothing new until the misses are cleaned up
}

/** New words that may be waiting for their first right answer at once. */
export function maxInFlight(share: number): number {
  return share >= 0.5 ? 5 : share >= 0.3 ? 4 : share > 0 ? 2 : 1;
}

type Why = "first" | "second" | "retry" | "confirm";
type Pending = { id: number; at: number; why: Why; type?: CardType };

export type Step =
  | { kind: "teach"; id: number }
  | { kind: "test"; id: number; type: CardType; again: boolean; nth: number };

export type Pacer = {
  seed: number;
  types: Record<number, CardType[]>; // card types each word has
  fresh: Record<number, true>; // words that are new this run
  due: number[]; // review words not asked yet
  unseen: number[]; // new words not taught yet
  pending: Pending[]; // words that are coming back
  done: number[]; // finished for this run, oldest first — only replayed when everything else has run out
  step: number; // steps handed out
  tests: number; // of them, tests
  taught: number; // of them, teach cards
  inFlight: number[]; // new words taught and not yet answered right
  asked: Record<number, number>;
  missed: Record<number, true>;
  recent: boolean[];
  last: number | null; // word of the step before (never the same word twice in a row, when there is a choice)
};

export function createPacer(words: ReadonlyArray<Pick<BlitzWord, "id" | "isNew" | "cards">>, seed: number): Pacer {
  const types: Pacer["types"] = {};
  const fresh: Pacer["fresh"] = {};
  const due: number[] = [];
  const unseen: number[] = [];
  for (const w of words) {
    if (w.cards.length === 0 || types[w.id]) continue;
    types[w.id] = w.cards.map((c) => c.type);
    if (w.isNew) {
      fresh[w.id] = true;
      unseen.push(w.id);
    } else due.push(w.id);
  }
  return {
    seed,
    types,
    fresh,
    due,
    unseen,
    pending: [],
    done: [],
    step: 0,
    tests: 0,
    taught: 0,
    inFlight: [],
    asked: {},
    missed: {},
    recent: [],
    last: null,
  };
}

/** The card type for a word's n-th asking (0-based): its types in a seeded order, in rotation. */
export function typeFor(p: Pick<Pacer, "types" | "seed">, id: number, nth: number): CardType {
  const order = seededShuffle<CardType>(p.types[id] ?? ["w2m"], p.seed + id * 31);
  return order[nth % order.length] ?? "w2m";
}

function emitTest(p: Pacer, id: number, forced?: CardType, again = false): { pacer: Pacer; step: Step } {
  const nth = p.asked[id] ?? 0;
  return {
    step: { kind: "test", id, type: forced ?? typeFor(p, id, nth), again, nth },
    pacer: { ...p, step: p.step + 1, tests: p.tests + 1, last: id },
  };
}

function emitTeach(p: Pacer): { pacer: Pacer; step: Step } {
  const id = p.unseen[0]!;
  return {
    step: { kind: "teach", id },
    pacer: {
      ...p,
      unseen: p.unseen.slice(1),
      pending: [...p.pending, { id, at: p.step + 1 + TEACH_GAP, why: "first" }],
      inFlight: [...p.inFlight, id],
      step: p.step + 1,
      taught: p.taught + 1,
      last: id,
    },
  };
}

function emitPending(p: Pacer, e: Pending): { pacer: Pacer; step: Step } {
  const rest = p.pending.filter((x) => x !== e);
  return emitTest({ ...p, pending: rest }, e.id, e.type, e.why === "retry");
}

/** Whether the next free slot should introduce a new word. */
export function wantsNew(p: Pacer): boolean {
  if (p.unseen.length === 0) return false;
  const share = newShare(p.recent);
  if (p.inFlight.length >= maxInFlight(share)) return false;
  if (p.due.length === 0) return true; // nothing to review: new words are the run
  return p.taught + 1 <= share * (p.step + 1);
}

/** Hand out the next step. Null only when the deck has no words at all. */
export function nextStep(p: Pacer): { pacer: Pacer; step: Step } | null {
  const byTime = [...p.pending].sort((a, b) => a.at - b.at);
  // 1. A card that is due back.
  const ready = byTime.find((e) => e.at <= p.step && e.id !== p.last);
  if (ready) return emitPending(p, ready);
  // 2. A new word, when accuracy allows one.
  if (wantsNew(p)) return emitTeach(p);
  // 3. The next review.
  if (p.due.length > 0) {
    const i = p.due[0] === p.last && p.due.length > 1 ? 1 : 0;
    const id = p.due[i]!;
    return emitTest({ ...p, due: p.due.filter((_, k) => k !== i) }, id);
  }
  // 4. Nothing else to show: bring a waiting card forward rather than stall.
  const early = byTime.find((e) => e.id !== p.last);
  if (early) return emitPending(p, early);
  if (p.unseen.length > 0) return emitTeach(p);
  // 5. Everything has been through: replay, least recently finished first —
  //    before showing the word that was just on screen again.
  const other = p.done.find((id) => id !== p.last);
  if (other !== undefined) return emitTest({ ...p, done: p.done.filter((id) => id !== other) }, other);
  if (byTime[0]) return emitPending(p, byTime[0]);
  const only = p.done[0];
  if (only === undefined) return null;
  return emitTest({ ...p, done: p.done.filter((id) => id !== only) }, only);
}

/** Record the answer to a test step and schedule what follows from it. */
export function afterAnswer(p: Pacer, step: Extract<Step, { kind: "test" }>, correct: boolean): Pacer {
  const { id } = step;
  const asked = { ...p.asked, [id]: (p.asked[id] ?? 0) + 1 };
  const recent = [...p.recent, correct].slice(-ACCURACY_WINDOW);
  const n = asked[id]!;
  const hadMiss = p.missed[id] === true;
  let pending = p.pending.filter((e) => e.id !== id);
  let done = p.done.filter((x) => x !== id);
  let inFlight = p.inFlight;
  let missed = p.missed;

  if (!correct) {
    // Back soon, same question (the screen shuffles its options).
    missed = { ...missed, [id]: true };
    pending = [...pending, { id, at: p.step + RETRY_GAP, why: "retry", type: step.type }];
  } else {
    inFlight = inFlight.filter((x) => x !== id);
    const firstPass = p.fresh[id] === true && n === 1;
    const corrected = hadMiss && step.again;
    if ((firstPass || corrected) && n < MAX_ASKS) {
      // Once more, later and from another angle.
      pending = [...pending, { id, at: p.step + SPACED_GAP, why: firstPass ? "second" : "confirm" }];
    } else {
      done = [...done, id];
    }
  }
  if (!correct && n >= MAX_ASKS) {
    // Asked enough for one run: leave it to the next one (FSRS has it as "again").
    pending = pending.filter((e) => e.id !== id);
    inFlight = inFlight.filter((x) => x !== id);
    done = [...done, id];
  }
  return { ...p, asked, recent, pending, done, inFlight, missed };
}

// ---------- splits ----------

/** Days until `target` at `perDay`, or null when there is no pace to project from. */
export function etaDays(known: number, target: number, perDay: number): number | null {
  if (target <= known) return 0;
  if (!(perDay > 0)) return null;
  return Math.ceil((target - known) / perDay);
}
