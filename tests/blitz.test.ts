import { describe, expect, test } from "vitest";
import {
  ACCURACY_WINDOW,
  afterAnswer,
  applyAnswer,
  BASE_POINTS,
  type BlitzCard,
  type BlitzWord,
  comboMultiplier,
  createPacer,
  etaDays,
  FAST_MS,
  gradeFor,
  MAX_ASKS,
  MAX_MULTIPLIER,
  MAX_SPEED_BONUS,
  maxInFlight,
  newShare,
  nextStep,
  type Pacer,
  pointsFor,
  reshuffled,
  RETRY_GAP,
  scoreRun,
  SLOW_MS,
  SPACED_GAP,
  speedBonus,
  type Step,
  ZERO_SCORE,
} from "../shared/blitz";
import {
  attemptsFor,
  buildWords,
  cleanAnswers,
  frontierOrder,
  senseKeys,
  shortMeaning,
  type WordRow,
} from "../src/worker/modes/blitz";

// ---------- scoring and combo ----------

describe("scoring", () => {
  test("a miss scores nothing and breaks the combo", () => {
    let s = ZERO_SCORE;
    for (let i = 0; i < 4; i++) s = applyAnswer(s, true, 1000);
    expect(s.combo).toBe(4);
    const before = s.score;
    s = applyAnswer(s, false, 300);
    expect(s.score).toBe(before);
    expect(s.combo).toBe(0);
    expect(s.maxCombo).toBe(4);
    expect(s.answered).toBe(5);
    expect(s.correct).toBe(4);
  });

  test("faster answers earn more, down to the base points", () => {
    expect(speedBonus(0)).toBe(MAX_SPEED_BONUS);
    expect(speedBonus(SLOW_MS)).toBe(0);
    expect(speedBonus(SLOW_MS * 3)).toBe(0);
    expect(speedBonus(1500)).toBeGreaterThan(speedBonus(3000));
    expect(pointsFor(true, 60_000, 0)).toBe(BASE_POINTS);
    expect(pointsFor(true, 100, 0)).toBe(BASE_POINTS + MAX_SPEED_BONUS);
    expect(pointsFor(false, 100, 12)).toBe(0);
  });

  test("the multiplier grows every five in a row and is capped", () => {
    expect([0, 4, 5, 9, 10, 15, 20, 400].map(comboMultiplier)).toEqual([1, 1, 2, 2, 3, 4, 5, MAX_MULTIPLIER]);
    // The fifth right answer in a row is the first one paid double.
    expect(pointsFor(true, SLOW_MS, 3)).toBe(BASE_POINTS);
    expect(pointsFor(true, SLOW_MS, 4)).toBe(BASE_POINTS * 2);
  });

  test("a run's score is the fold of its answers, and a streak beats the same answers broken up", () => {
    const streak = Array.from({ length: 10 }, () => ({ correct: true, ms: 2000 }));
    const broken = streak.map((a, i) => (i === 4 ? { correct: false, ms: 2000 } : a));
    const a = scoreRun(streak);
    const b = scoreRun(broken);
    expect(a.maxCombo).toBe(10);
    expect(b.maxCombo).toBe(5);
    expect(a.score).toBeGreaterThan(b.score + BASE_POINTS);
    expect(scoreRun([])).toEqual(ZERO_SCORE);
  });
});

// ---------- grade from answer time ----------

describe("grade from answer time", () => {
  test("fast is easy, normal good, slow hard, a miss again", () => {
    expect(gradeFor(true, 400)).toBe("easy");
    expect(gradeFor(true, FAST_MS)).toBe("easy");
    expect(gradeFor(true, FAST_MS + 1)).toBe("good");
    expect(gradeFor(true, SLOW_MS)).toBe("good");
    expect(gradeFor(true, SLOW_MS + 1)).toBe("hard");
    expect(gradeFor(false, 100)).toBe("again");
    expect(gradeFor(false, 9000)).toBe("again");
  });

  test("one attempt per answer, in order, graded by speed", () => {
    const attempts = attemptsFor([
      { id: 7, type: "w2m", correct: false, ms: 900 },
      { id: 7, type: "w2m", correct: true, ms: 6000 },
      { id: 7, type: "m2w", correct: true, ms: 800 },
    ]);
    expect(attempts.map((a) => [a.itemIds, a.correct, a.grade])).toEqual([
      [[7], false, "again"],
      [[7], true, "hard"],
      [[7], true, "easy"],
    ]);
    expect(attempts.map((a) => a.exerciseType)).toEqual(["blitz_w2m", "blitz_w2m", "blitz_m2w"]);
  });

  test("speed right after a teach card or a miss is not 'easy'", () => {
    const fast = (id: number, correct = true) => ({ id, type: "w2m" as const, correct, ms: 500 });
    const grades = attemptsFor([fast(1), fast(1), fast(2), fast(2, false), fast(2), fast(2)], new Set([1])).map(
      (a) => a.grade,
    );
    expect(grades).toEqual([
      "good", // word 1 is new: first answer, seconds after its teach card
      "easy", // its second answer counts in full
      "easy", // word 2 is a review: fast is easy straight away
      "again",
      "good", // the retry after the miss
      "easy",
    ]);
  });

  test("a posted answer log is cleaned before it is trusted", () => {
    const cleaned = cleanAnswers([
      { id: 1, type: "w2m", correct: true, ms: 1200.4 },
      { id: 2, type: "nope", correct: true, ms: 1 },
      { id: "3", type: "w2m", correct: true, ms: 1 },
      { id: 4, type: "s2t", correct: "yes", ms: 1 },
      { id: 5, type: "r2w", correct: false, ms: -50 },
      { id: 6, type: "m2w", correct: true, ms: 9e9 },
      null,
    ]);
    expect(cleaned).toEqual([
      { id: 1, type: "w2m", correct: true, ms: 1200 },
      { id: 5, type: "r2w", correct: false, ms: 0 },
      { id: 6, type: "m2w", correct: true, ms: 60_000 },
    ]);
    expect(cleanAnswers("x")).toEqual([]);
  });
});

// ---------- the pacer ----------

const card = (type: BlitzCard["type"]): BlitzCard => ({ type, options: ["a", "b", "c", "d"], answer: 0 });
const word = (id: number, isNew: boolean, types: BlitzCard["type"][] = ["w2m", "m2w", "r2w"]): BlitzWord => ({
  id,
  t: `w${id}`,
  g: `g${id}`,
  isNew,
  cards: types.map(card),
});

type Test = Extract<Step, { kind: "test" }>;

/** Play `n` steps, answering each test with `answer(step)`. */
function play(p: Pacer, n: number, answer: (s: Test, i: number) => boolean): { pacer: Pacer; steps: Step[] } {
  const steps: Step[] = [];
  for (let i = 0; i < n; i++) {
    const res = nextStep(p);
    if (!res) break;
    p = res.pacer;
    steps.push(res.step);
    if (res.step.kind === "test") p = afterAnswer(p, res.step, answer(res.step, i));
  }
  return { pacer: p, steps };
}

describe("missed cards come back", () => {
  const due = Array.from({ length: 30 }, (_, i) => word(i + 1, false));

  test("a missed card returns after a couple of other cards, as the same question", () => {
    let missedType: string | null = null;
    const { steps } = play(createPacer(due, 3), 8, (s) => {
      if (s.id === 1 && !s.again) {
        missedType = s.type;
        return false;
      }
      return true;
    });
    const ids = steps.map((s) => s.id);
    expect(ids[0]).toBe(1);
    const back = ids.indexOf(1, 1);
    expect(back).toBe(1 + RETRY_GAP);
    const retry = steps[back] as Test;
    expect(retry.again).toBe(true);
    expect(retry.type).toBe(missedType);
  });

  test("once corrected it is checked once more, later", () => {
    const { steps } = play(createPacer(due, 3), 20, (s) => !(s.id === 1 && !s.again && s.nth === 0));
    const at = steps.map((s, i) => (s.id === 1 ? i : -1)).filter((i) => i >= 0);
    expect(at).toHaveLength(3); // the miss, the retry, the later check
    expect(at[2]! - at[1]!).toBeGreaterThanOrEqual(SPACED_GAP);
    expect((steps[at[2]!] as Test).again).toBe(false);
  });

  test("a word that keeps being missed is dropped after a few askings", () => {
    const { steps, pacer } = play(createPacer(due, 3), 30, (s) => s.id !== 1);
    expect(steps.filter((s) => s.id === 1)).toHaveLength(MAX_ASKS);
    expect(pacer.pending.some((e) => e.id === 1)).toBe(false);
  });

  test("the same word is never shown twice in a row while there is a choice", () => {
    const words = [...due.slice(0, 6), ...Array.from({ length: 6 }, (_, i) => word(100 + i, true))];
    const { steps } = play(createPacer(words, 9), 60, (_, i) => i % 3 !== 0);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.id).not.toBe(steps[i - 1]!.id);
  });

  test("a card that comes back keeps its answer under a new order", () => {
    const base: BlitzCard = { type: "w2m", options: ["right", "x", "y", "z"], answer: 0 };
    const orders = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const c = reshuffled(base, seed);
      expect([...c.options].sort()).toEqual([...base.options].sort());
      expect(c.options[c.answer]).toBe("right");
      orders.add(c.options.join());
    }
    expect(orders.size).toBeGreaterThan(3);
  });
});

describe("new-word pacing", () => {
  test("the share of new words follows accuracy", () => {
    const run = (right: number) =>
      Array.from({ length: ACCURACY_WINDOW }, (_, i) => i < right);
    expect(newShare([])).toBeGreaterThan(0);
    expect(newShare(run(8))).toBeGreaterThan(newShare(run(6)));
    expect(newShare(run(6))).toBeGreaterThan(newShare(run(5)));
    expect(newShare(run(4))).toBe(0);
    expect(maxInFlight(newShare(run(8)))).toBeGreaterThan(maxInFlight(newShare(run(4))));
  });

  test("a new word is taught before it is tested, and tested twice in the run", () => {
    const words = [word(1, true), word(2, true), word(3, true), word(4, true)];
    const { steps } = play(createPacer(words, 5), 40, () => true);
    for (const w of words) {
      const mine = steps.filter((s) => s.id === w.id);
      expect(mine[0]!.kind).toBe("teach");
      const tests = mine.filter((s): s is Test => s.kind === "test");
      expect(tests.length).toBeGreaterThanOrEqual(2);
      expect(tests[0]!.type).not.toBe(tests[1]!.type); // from another angle the second time
    }
    // Teach and test are close, but never back to back while another card exists.
    const teachAt = steps.findIndex((s) => s.kind === "teach" && s.id === 1);
    const testAt = steps.findIndex((s) => s.kind === "test" && s.id === 1);
    expect(testAt - teachAt).toBe(2);
  });

  test("due words lead; new words are mixed in at the share", () => {
    const words = [
      ...Array.from({ length: 40 }, (_, i) => word(i + 1, false)),
      ...Array.from({ length: 20 }, (_, i) => word(100 + i, true)),
    ];
    const { steps } = play(createPacer(words, 2), 40, () => true);
    expect(steps[0]).toMatchObject({ kind: "test", id: 1 });
    const teaches = steps.filter((s) => s.kind === "teach").length;
    expect(teaches).toBeGreaterThan(4);
    expect(teaches).toBeLessThan(21);
    // Reviews come in deck order.
    const reviews = steps.filter((s) => s.kind === "test" && s.id < 100 && s.nth === 0).map((s) => s.id);
    expect(reviews).toEqual([...reviews].sort((a, b) => a - b));
  });

  test("no new words while answers keep going wrong", () => {
    const words = [
      ...Array.from({ length: 40 }, (_, i) => word(i + 1, false)),
      ...Array.from({ length: 20 }, (_, i) => word(100 + i, true)),
    ];
    const first = play(createPacer(words, 2), 30, () => false);
    // The opening share allows one before there is any accuracy to go on; after that, none.
    expect(first.steps.filter((s) => s.kind === "teach").length).toBeLessThanOrEqual(1);
    const second = play(createPacer(words, 2), 30, () => true);
    expect(second.steps.filter((s) => s.kind === "teach").length).toBeGreaterThan(5);
  });

  test("a deck that runs out replays its words instead of stopping", () => {
    const { steps } = play(createPacer([word(1, false), word(2, false), word(3, true)], 1), 25, () => true);
    expect(steps).toHaveLength(25);
    expect(nextStep(createPacer([], 1))).toBeNull();
  });
});

// ---------- deck building ----------

const row = (id: number, trad: string, gloss: string, extra: Partial<WordRow> = {}): WordRow => ({
  id,
  trad,
  pinyin: `p${id}`,
  zhuyin: `z${id}`,
  plain: `p${id}`,
  gloss,
  tbcl: 1,
  band: 1,
  rank: id,
  simp: null,
  senses: null,
  ...extra,
});

const HAN = "天地人日月水火木金土山川風雨雷電花草樹鳥魚馬牛羊豬狗貓雞鴨鵝";
/** A lexicon of distinct one- and two-character words with distinct meanings. */
function lexicon(n: number): WordRow[] {
  const chars = [...HAN];
  return Array.from({ length: n }, (_, i) => {
    const a = chars[i % chars.length]!;
    const b = chars[(i * 7 + 3) % chars.length]!;
    const trad = i % 2 === 0 ? `${a}${i}` : `${a}${b}${i}`; // the digit keeps every word distinct
    return row(1000 + i, trad, i % 3 === 0 ? `to verb${i}` : `noun${i}`, {
      tbcl: 1 + (i % 2),
      rank: 500 + i,
      simp: i % 4 === 0 ? `s${i}` : null,
    });
  });
}

describe("deck building", () => {
  test("the frontier is lowest level first (TBCL, else TOCFL band), then the commonest", () => {
    const words = [
      row(1, "甲", "a", { tbcl: 2, rank: 5 }),
      row(2, "乙", "b", { tbcl: 1, rank: 900 }),
      row(3, "丙", "c", { tbcl: null, band: 1, rank: 40 }),
      row(4, "丁", "d", { tbcl: 1, rank: 7 }),
      row(5, "戊", "e", { tbcl: null, band: null, rank: 1 }),
      row(6, "己", "f", { tbcl: 1, rank: null }),
      row(7, "庚", "g", { tbcl: 3, band: 1, rank: 2 }),
    ];
    expect(frontierOrder(words).map((w) => w.id)).toEqual([4, 3, 2, 6, 1, 7, 5]);
  });

  test("due words come before new ones; new ones in frontier order", () => {
    const pool = lexicon(120);
    const due = [row(1, "學", "to learn", { rank: 300 }), row(2, "書", "book", { rank: 20 })];
    const fresh = [
      row(11, "茶", "tea", { tbcl: 2, rank: 10 }),
      row(12, "飯", "cooked rice", { tbcl: 1, rank: 80 }),
      row(13, "麵", "noodles", { tbcl: 1, rank: 30 }),
    ];
    const deck = buildWords({ due, fresh, pool, seed: 11 });
    expect(deck.map((w) => w.id)).toEqual([1, 2, 13, 12, 11]);
    expect(deck.map((w) => w.isNew)).toEqual([false, false, true, true, true]);
  });

  test("every card has four distinct options and exactly one right answer", () => {
    const pool = lexicon(160);
    for (const seed of [1, 2, 3, 99]) {
      const deck = buildWords({ due: pool.slice(0, 20), fresh: pool.slice(20, 60), pool, seed });
      expect(deck.length).toBe(60);
      for (const w of deck) {
        expect(w.cards.length).toBeGreaterThanOrEqual(3);
        for (const c of w.cards) {
          expect(c.options).toHaveLength(4);
          expect(new Set(c.options).size).toBe(4);
          const right = c.type === "w2m" ? w.g : w.t;
          expect(c.options.filter((o) => o === right)).toHaveLength(1);
          expect(c.options[c.answer]).toBe(right);
        }
        // Simplified → traditional only when the simplified form differs.
        expect(w.cards.some((c) => c.type === "s2t")).toBe(w.simp !== undefined);
      }
    }
  });

  test("a wrong option is never a second right answer", () => {
    const filler = lexicon(80);
    const can = row(1, "會", "can", { senses: JSON.stringify(["to be able to", "will"]) });
    const rivals = [
      row(2, "能", "can", { senses: JSON.stringify(["might possibly"]) }), // same meaning
      row(3, "可", "to be able to"), // shares a sense
      row(4, "他", "he", { pinyin: "tā", zhuyin: "ㄊㄚ", plain: "ta" }),
      row(5, "她", "she", { pinyin: "tā", zhuyin: "ㄊㄚ", plain: "ta" }), // same sound as 他
      row(6, "发", "hair", { simp: null }), // its own form equals the simplified of 發
      row(7, "發", "to send out", { simp: "发" }),
    ];
    for (const seed of [1, 5, 42, 1234]) {
      const deck = buildWords({ due: [can, ...rivals], fresh: [], pool: filler, seed });
      const byId = new Map(deck.map((w) => [w.id, w]));
      const cardOf = (id: number, type: BlitzCard["type"]) => byId.get(id)!.cards.find((c) => c.type === type)!;

      expect(cardOf(1, "m2w").options).not.toContain("能");
      expect(cardOf(1, "m2w").options).not.toContain("可");
      const meanings = cardOf(1, "w2m").options;
      expect(meanings.filter((m) => m.startsWith("can"))).toHaveLength(1);
      expect(meanings).not.toContain("to be able to");
      expect(cardOf(4, "r2w").options).not.toContain("她");
      expect(cardOf(5, "r2w").options).not.toContain("他");
      expect(cardOf(7, "s2t").options).not.toContain("发");
    }
  });

  test("words with no meaning fit to show are left out, and too small a pool builds no card", () => {
    const pool = lexicon(60);
    const deck = buildWords({
      due: [],
      fresh: [row(1, "臺", "variant of 台[tai2]"), row(2, "〇", ""), row(3, "茶", "tea")],
      pool,
      seed: 4,
    });
    expect(deck.map((w) => w.id)).toEqual([3]);
    expect(buildWords({ due: [row(3, "茶", "tea")], fresh: [], pool: lexicon(2), seed: 4 })).toEqual([]);
  });

  test("the deck is capped, and the same seed deals the same deck", () => {
    const pool = lexicon(200);
    const input = { due: pool.slice(0, 50), fresh: pool.slice(50, 150), pool, seed: 8, maxDue: 10, maxNew: 5 };
    const a = buildWords(input);
    expect(a.filter((w) => !w.isNew)).toHaveLength(10);
    expect(a.filter((w) => w.isNew)).toHaveLength(5);
    expect(buildWords(input)).toEqual(a);
    expect(buildWords({ ...input, seed: 9 })).not.toEqual(a);
  });

  test("a new word carries a hint from its characters", () => {
    const chars = new Map([
      ["好", { trad: "好", gloss: "good", data: JSON.stringify({ etym: { hint: "A woman with her child.", forms: { oracle: 2 } } }) }],
      ["我", { trad: "我", gloss: "I; me", data: "{}" }],
      ["們", { trad: "們", gloss: "plural marker", data: "{}" }],
    ]);
    const deck = buildWords({
      due: [row(3, "好", "good")],
      fresh: [row(1, "好", "good"), row(2, "我們", "we")],
      pool: lexicon(80),
      chars,
      seed: 3,
    });
    const byId = new Map(deck.map((w) => [w.id, w]));
    expect(byId.get(1)!.hint).toEqual({ origin: "A woman with her child.", oracle: true });
    expect(byId.get(2)!.hint).toEqual({ parts: [{ c: "我", g: "I" }, { c: "們", g: "plural marker" }] });
    expect(byId.get(3)!.hint).toBeUndefined(); // a review needs no teach card
  });

  test("meanings are trimmed to the senses worth showing", () => {
    expect(shortMeaning(["of", "~'s", "(used after an attribute)", "really and truly"])).toBe(
      "of · ~'s · really and truly",
    );
    expect(shortMeaning(["a very long first sense that still has to be shown whole", "short"])).toBe(
      "a very long first sense that still has to be shown whole",
    );
    expect([...senseKeys(["to speak; to say (sth)", "The Word", "a book"])].sort()).toEqual([
      "book",
      "say",
      "speak",
      "word",
    ]);
  });
});

// ---------- splits ----------

test("the pace projection", () => {
  expect(etaDays(40, 100, 12)).toBe(5);
  expect(etaDays(40, 100, 0)).toBeNull();
  expect(etaDays(100, 100, 3)).toBe(0);
});
