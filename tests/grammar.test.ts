import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { compile, keyOf, lintExercise, NOTES_PATH, patternId, type GrammarNote } from "../scripts/build-grammar";
import { Exercise, Sentence, type Token } from "../shared/schemas";
import { applyRating, cardState } from "../shared/srs";
import { diagGrade, lessonExercises, reviewExercises, stageOf, statusOf, type Note } from "../src/worker/modes/grammar";
import {
  hitCeiling,
  LIMITS,
  metSample,
  missedOrder,
  nextQuestion,
  plan,
  resolve,
  tally,
  verdicts,
  type Answer,
  type DiagPoint,
  type Question,
} from "../web/src/modes/grammar/diagnostic";

const HAN = /[㐀-鿿]/;

// ---------- the authored points ----------

describe("authored grammar points", () => {
  const built = compile();
  const official = (JSON.parse(fs.readFileSync(new URL("../data/seed/grammar.json", import.meta.url), "utf8")) as Array<{ key: string; n: number; level: number }>).filter(
    (g) => g.level <= 2,
  );
  const notes = Object.entries(built.notes);

  test("the build finds nothing wrong", () => {
    expect(built.problems).toEqual([]);
  });

  test("all 107 points of levels 1–2* are written, under their official keys", () => {
    expect(official).toHaveLength(107);
    expect(Object.keys(built.notes).sort()).toEqual(official.map((g) => g.key).sort());
  });

  test("every point has its fields", () => {
    for (const [key, n] of notes) {
      expect(n.title.length, `${key} title`).toBeGreaterThan(2);
      expect(["met", "missed"], `${key} duo`).toContain(n.duo);
      expect(n.structure.length, `${key} structure`).toBeGreaterThan(0);
      expect(n.explanation.length, `${key} explanation`).toBeGreaterThanOrEqual(40);
      expect(n.sentences.length, `${key} examples`).toBeGreaterThanOrEqual(2);
      expect(n.sentences.length, `${key} examples`).toBeLessThanOrEqual(3);
      expect(n.practice.length, `${key} practice`).toBeGreaterThanOrEqual(2);
      expect(n.probes.length, `${key} probes`).toBeGreaterThanOrEqual(2);
      for (const i of n.probes) expect(["cloze", "pick"], `${key} probe ${i}`).toContain(n.practice[i]?.type);
      if (n.duo === "missed") {
        expect(n.practice.length, `${key}: a missed point has three or more practice items`).toBeGreaterThanOrEqual(3);
        expect(n.practice.some((e) => e.type === "translate_to_zh" || e.type === "translate_to_en"), `${key}: a sentence to build`).toBe(true);
      }
    }
  });

  test("every Chinese token has a reading, in pinyin and in zhuyin", () => {
    const check = (key: string, t: Token) => {
      if (!HAN.test(t.t)) return;
      expect(t.p, `${key} ${t.t} pinyin`).toBeTruthy();
      expect(t.z, `${key} ${t.t} zhuyin`).toBeTruthy();
      expect(t.p!.split(" ").length, `${key} ${t.t}: one zhuyin syllable per pinyin syllable`).toBe(t.z!.split(" ").length);
    };
    for (const [key, n] of notes) {
      for (const s of n.sentences) s.tokens.forEach((t) => check(key, t));
      for (const part of [...n.rich.structure, ...n.rich.explanation]) if (typeof part !== "string") check(key, part);
      for (const e of n.practice) {
        if ("sentence" in e) e.sentence.tokens.forEach((t) => check(key, t));
        if (e.type === "cloze") e.options.forEach((t) => check(key, t));
        if (e.type === "translate_to_zh") e.bank.forEach((t) => check(key, t));
        if (e.type === "pick") for (const f of [e.stem, ...e.options]) if (f?.token) check(key, f.token);
      }
    }
  });

  test("exercises are valid, answerable, and credited to their pattern", () => {
    for (const [key, n] of notes) {
      const id = patternId(Number(key.slice(5)));
      for (const s of n.sentences) expect(Sentence.safeParse(s).success, `${key} example`).toBe(true);
      const ids = new Set<string>();
      for (const e of n.practice) {
        expect(Exercise.safeParse(e).success, `${key} ${e.id}`).toBe(true);
        expect(lintExercise(e), `${key} ${e.id}`).toEqual([]);
        expect(e.itemIds, `${key} ${e.id}`).toEqual([id]);
        expect(ids.has(e.id), `${key} ${e.id} repeated`).toBe(false);
        ids.add(e.id);
        if (e.type === "cloze") {
          // the answer is among the options, and it is the blanked word
          expect(e.options.map((o) => o.t)).toContain(e.answer);
          expect(e.sentence.tokens[e.blankIndex]?.t).toBe(e.answer);
        }
        if (e.type === "translate_to_zh") {
          // the tile bank can build the answer
          const bank = e.bank.map((t) => t.t);
          for (const t of e.sentence.tokens) {
            const at = bank.indexOf(t.t);
            expect(at, `${key} ${e.id}: tile ${t.t}`).toBeGreaterThanOrEqual(0);
            bank.splice(at, 1);
          }
        }
        if (e.type === "translate_to_en") {
          const bank = e.bank.map((w) => w.toLowerCase());
          for (const w of e.answer) {
            const at = bank.indexOf(w.toLowerCase());
            expect(at, `${key} ${e.id}: word ${w}`).toBeGreaterThanOrEqual(0);
            bank.splice(at, 1);
          }
        }
      }
    }
  });

  test("the lint catches a broken exercise", () => {
    const tok = (t: string): Token => ({ t, p: "a", z: "ㄚ" });
    const cloze: Exercise = { id: "x", itemIds: [1], type: "cloze", sentence: { tokens: [tok("我"), tok("是")], en: "" }, blankIndex: 1, options: [tok("很"), tok("在"), tok("有")], answer: "是" };
    expect(lintExercise(cloze)).toContain("the answer is not among the options");
    const order: Exercise = { id: "y", itemIds: [1], type: "translate_to_zh", sentence: { tokens: [tok("我"), tok("是"), tok("我")], en: "" }, bank: [tok("我"), tok("是"), tok("他")] };
    expect(lintExercise(order)).toContain("the tile bank cannot build the answer");
    const unread: Exercise = { ...order, bank: [tok("我"), tok("是"), tok("我"), { t: "他" }] };
    expect(lintExercise(unread)).toContain("no reading: 他");
  });

  test("grammar-notes.json is the compiled output of data/grammar", () => {
    const onDisk = JSON.parse(fs.readFileSync(NOTES_PATH, "utf8")) as Record<string, GrammarNote>;
    expect(onDisk).toEqual(JSON.parse(JSON.stringify(built.notes)));
  });

  test("keys and ids follow the TBCL number", () => {
    expect(keyOf(7)).toBe("tbcl-007");
    expect(patternId(94)).toBe(22094);
  });
});

// ---------- the diagnostic ----------

/** A list shaped like the real one: `met` and `missed` points per stage, numbered in order. */
function makePoints(shape: Array<[met: number, missed: number]>): DiagPoint[] {
  const out: DiagPoint[] = [];
  let n = 1;
  shape.forEach(([met, missed], stage) => {
    for (let i = 0; i < met + missed; i++) {
      out.push({ key: `p${n}`, n, stage, duo: i < met ? "met" : "missed", probes: 2 });
      n++;
    }
  });
  return out;
}
const REAL_SHAPE: Array<[number, number]> = [[7, 0], [4, 4], [14, 32], [3, 43]];

/** Play a run: `answer` decides each reply. Returns the questions asked and the answers given. */
function run(
  points: DiagPoint[],
  answer: (q: Question, p: DiagPoint) => { correct: boolean; idk?: boolean },
  msPerQuestion = 5_000,
): { asked: Question[]; answers: Answer[] } {
  const answers: Answer[] = [];
  const asked: Question[] = [];
  for (let guard = 0; guard < 500; guard++) {
    const q = nextQuestion(points, answers, answers.length * msPerQuestion);
    if (!q) break;
    asked.push(q);
    answers.push({ ...q, ...answer(q, points.find((p) => p.key === q.key)!) });
  }
  return { asked, answers };
}
const duoOf = (points: DiagPoint[], key: string) => points.find((p) => p.key === key)!.duo;

describe("diagnostic: what the answers to one point mean", () => {
  const met: DiagPoint = { key: "m", n: 1, stage: 0, duo: "met", probes: 2 };
  const missed: DiagPoint = { key: "x", n: 2, stage: 2, duo: "missed", probes: 2 };
  const a = (correct: boolean, idk = false): Answer => ({ key: "k", probe: 0, correct, idk });

  test("a point Duolingo taught is confirmed by one right answer", () => {
    expect(resolve(met, [a(true)])).toEqual({ status: "solid", nextProbe: null });
  });
  test("a miss on it asks the second probe: right → shaky, wrong → missing", () => {
    expect(resolve(met, [a(false)])).toEqual({ status: null, nextProbe: 1 });
    expect(resolve(met, [a(false), a(true)]).status).toBe("shaky");
    expect(resolve(met, [a(false), a(false)]).status).toBe("missing");
  });
  test("a point Duolingo skipped is missing after one miss, solid only after two right answers", () => {
    expect(resolve(missed, [a(false)])).toEqual({ status: "missing", nextProbe: null });
    expect(resolve(missed, [a(true)])).toEqual({ status: null, nextProbe: 1 });
    expect(resolve(missed, [a(true), a(true)]).status).toBe("solid");
    expect(resolve(missed, [a(true), a(false)]).status).toBe("shaky");
  });
  test("“I don't know” settles a point as missing at once", () => {
    expect(resolve(met, [a(false, true)])).toEqual({ status: "missing", nextProbe: null });
    expect(resolve(missed, [a(false, true)])).toEqual({ status: "missing", nextProbe: null });
  });
  test("with a single probe there is no second question", () => {
    expect(resolve({ ...met, probes: 1 }, [a(false)]).status).toBe("missing");
    expect(resolve({ ...missed, probes: 1 }, [a(true)]).status).toBe("solid");
  });
});

describe("diagnostic: which point comes next", () => {
  const points = makePoints(REAL_SHAPE);

  test("the real list has 107 points, 28 of them probably taught", () => {
    expect(points).toHaveLength(107);
    expect(points.filter((p) => p.duo === "met")).toHaveLength(28);
  });

  test("it opens with a warm-up of points he has probably met", () => {
    const { asked } = run(points, () => ({ correct: true }));
    expect(asked.slice(0, LIMITS.warmup).map((q) => duoOf(points, q.key))).toEqual(Array(LIMITS.warmup).fill("met"));
  });

  test("after the warm-up it is weighted toward the missed candidates: five to one", () => {
    const order = plan(points, []).map((p) => p.duo);
    expect(order.slice(0, LIMITS.warmup + 12)).toEqual([
      ...Array(LIMITS.warmup).fill("met"),
      ...["missed", "missed", "missed", "missed", "missed", "met", "missed", "missed", "missed", "missed", "missed", "met"],
    ]);
    // In a run where he knows about one missed candidate in four, most questions are about those candidates.
    let i = 0;
    const { asked } = run(points, (_q, p) => ({ correct: p.duo === "met" || i++ % 4 === 0 }));
    const missed = asked.filter((q) => duoOf(points, q.key) === "missed").length;
    expect(missed / asked.length).toBeGreaterThan(0.8);
  });

  test("missed candidates are sampled across the levels, not bottom-up", () => {
    const first = missedOrder(points).slice(0, 12);
    expect(new Set(first.map((p) => p.stage))).toEqual(new Set([1, 2, 3]));
    // and each level is still walked in order
    for (const stage of [1, 2, 3]) {
      const ns = missedOrder(points).filter((p) => p.stage === stage).map((p) => p.n);
      expect(ns).toEqual([...ns].sort((x, y) => x - y));
    }
    expect(missedOrder(points)).toHaveLength(79);
  });

  test("only a sample of the met points is asked while they keep going right", () => {
    const { answers } = run(points, () => ({ correct: true }));
    const met = new Set(answers.filter((x) => duoOf(points, x.key) === "met").map((x) => x.key));
    expect(met.size).toBeLessThanOrEqual(Math.ceil(28 / LIMITS.metStep));
    expect(metSample(points, [])).toHaveLength(Math.ceil(28 / LIMITS.metStep));
  });

  test("a miss on a met point asks its second probe next, then widens the sample", () => {
    const first = nextQuestion(points, [], 0)!;
    expect(first.probe).toBe(0);
    const miss: Answer = { ...first, correct: false };
    expect(nextQuestion(points, [miss], 0)).toEqual({ key: first.key, probe: 1 });
    const before = metSample(points, []);
    const after = metSample(points, [miss]);
    expect(after.length).toBe(before.length + LIMITS.expand);
    expect(after.slice(0, before.length)).toEqual(before); // the plan only grows at its end
  });

  test("a right answer on a missed candidate is checked with the second probe", () => {
    const answers: Answer[] = [];
    let q = nextQuestion(points, answers, 0)!;
    while (duoOf(points, q.key) === "met") {
      answers.push({ ...q, correct: true });
      q = nextQuestion(points, answers, 0)!;
    }
    answers.push({ ...q, correct: true });
    expect(nextQuestion(points, answers, 0)).toEqual({ key: q.key, probe: 1 });
  });

  test("no question is asked twice", () => {
    for (const reply of [() => ({ correct: true }), () => ({ correct: false }), (q: Question) => ({ correct: q.probe === 0 })]) {
      const { asked } = run(points, reply);
      const seen = asked.map((q) => `${q.key}/${q.probe}`);
      expect(new Set(seen).size).toBe(seen.length);
    }
  });

  test("the plan is the same list every time", () => {
    expect(plan(points, []).map((p) => p.key)).toEqual(plan(makePoints(REAL_SHAPE), []).map((p) => p.key));
  });
});

describe("diagnostic: when it stops", () => {
  const points = makePoints(REAL_SHAPE);

  test("at the question limit", () => {
    const { answers } = run(points, () => ({ correct: true }), 1_000);
    // one over is allowed: a point half asked is finished
    expect(answers.length).toBeGreaterThanOrEqual(LIMITS.maxQuestions);
    expect(answers.length).toBeLessThanOrEqual(LIMITS.maxQuestions + 1);
  });

  test("at ten minutes", () => {
    const { answers } = run(points, () => ({ correct: true }), 30_000);
    expect(answers.length).toBeLessThanOrEqual(LIMITS.maxMs / 30_000 + 1);
    expect(nextQuestion(points, [], LIMITS.maxMs)).toBeNull();
  });

  test("a point waiting for its second probe is finished even past the limits", () => {
    const first = nextQuestion(points, [], 0)!;
    const miss: Answer = { ...first, correct: false };
    expect(nextQuestion(points, [miss], LIMITS.maxMs + 1)).toEqual({ key: first.key, probe: 1 });
    expect(nextQuestion(points, [miss, { ...first, probe: 1, correct: false }], LIMITS.maxMs + 1)).toBeNull();
  });

  test("six missed candidates in a row end the search; the met sample is still finished", () => {
    const { answers } = run(points, (_q, p) => (p.duo === "met" ? { correct: true } : { correct: false, idk: true }));
    const missed = answers.filter((x) => duoOf(points, x.key) === "missed");
    expect(missed).toHaveLength(LIMITS.ceiling);
    expect(hitCeiling(points, answers)).toBe(true);
    const met = answers.filter((x) => duoOf(points, x.key) === "met");
    expect(met).toHaveLength(Math.ceil(28 / LIMITS.metStep));
    expect(answers.length).toBeLessThan(20); // "quick": a beginner is done in a couple of minutes
  });

  test("a right answer in between keeps it going", () => {
    let i = 0;
    const { answers } = run(points, (_q, p) => (p.duo === "met" ? { correct: true } : { correct: i++ % 4 === 3 }));
    expect(hitCeiling(points, answers)).toBe(false);
    expect(answers.length).toBeGreaterThanOrEqual(LIMITS.maxQuestions);
  });

  test("when every point has been asked", () => {
    const few = makePoints([[2, 0], [1, 2]]);
    const { asked, answers } = run(few, () => ({ correct: true }));
    // the met sample is one point in four; both missed points take two probes
    expect(asked.filter((q) => duoOf(few, q.key) === "missed")).toHaveLength(4);
    expect(nextQuestion(few, answers, 0)).toBeNull();
  });

  test("an empty list asks nothing", () => {
    expect(nextQuestion([], [], 0)).toBeNull();
  });
});

describe("diagnostic: the result", () => {
  const points = makePoints(REAL_SHAPE);

  test("every point gets a status", () => {
    const { answers } = run(points, (q) => ({ correct: q.key.length % 2 === 0 }));
    const v = verdicts(points, answers);
    expect(Object.keys(v)).toHaveLength(points.length);
    const t = tally(v);
    expect(t.solid + t.shaky + t.missing).toBe(points.length);
    expect(t.tested).toBe(new Set(answers.map((x) => x.key)).size);
  });

  test("a strong run: asked points solid, unasked met points assumed solid, unasked missed points assumed missing", () => {
    const { answers } = run(points, () => ({ correct: true }));
    const v = verdicts(points, answers);
    const askedKeys = new Set(answers.map((x) => x.key));
    for (const p of points) {
      if (askedKeys.has(p.key)) {
        // the last point may have been cut off after one probe by the question limit
        expect(["solid", "shaky"], p.key).toContain(v[p.key]!.status);
        expect(v[p.key]!.tested).toBe(true);
      } else {
        expect(v[p.key], p.key).toEqual({ status: p.duo === "met" ? "solid" : "missing", tested: false });
      }
    }
  });

  test("a beginner's run: unasked met points follow how the sample went", () => {
    const allWrong = run(points, () => ({ correct: false }));
    const v = verdicts(points, allWrong.answers);
    const unasked = points.filter((p) => p.duo === "met" && !allWrong.answers.some((x) => x.key === p.key));
    expect(unasked.length).toBeGreaterThan(0);
    for (const p of unasked) expect(v[p.key]).toEqual({ status: "missing", tested: false });
    // half right → shaky
    let i = 0;
    const half = run(points, (_q, p) => (p.duo === "met" ? { correct: i++ % 2 === 0, idk: true } : { correct: false }));
    const hv = verdicts(points, half.answers);
    const stillUnasked = points.filter((p) => p.duo === "met" && !half.answers.some((x) => x.key === p.key));
    for (const p of stillUnasked) expect(hv[p.key]!.status).toBe("shaky");
  });

  test("a later run asks only what was left, and keeps the earlier verdicts", () => {
    const one = run(points, (_q, p) => ({ correct: p.duo === "met" }));
    const v1 = verdicts(points, one.answers);
    const left = points.filter((p) => !v1[p.key]!.tested);
    expect(left.length).toBeGreaterThan(0);
    const two = run(left, () => ({ correct: true }));
    expect(two.answers.every((x) => !v1[x.key]!.tested)).toBe(true);
    const v2 = verdicts(points, two.answers, v1);
    for (const p of points) if (v1[p.key]!.tested) expect(v2[p.key]).toEqual(v1[p.key]);
    expect(tally(v2).tested).toBeGreaterThan(tally(v1).tested);
  });

  test("a point cut off after one of two probes is shaky, not guessed at", () => {
    const missed = points.find((p) => p.duo === "missed")!;
    expect(verdicts(points, [{ key: missed.key, probe: 0, correct: true }])[missed.key]).toEqual({ status: "shaky", tested: true });
  });

  test("random runs always end, within the limit", () => {
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    for (let i = 0; i < 40; i++) {
      const { answers } = run(points, () => (rnd() < 0.15 ? { correct: false, idk: true } : { correct: rnd() < 0.5 }), 1_000);
      expect(answers.length).toBeLessThanOrEqual(LIMITS.maxQuestions + 1);
      expect(Object.keys(verdicts(points, answers))).toHaveLength(points.length);
    }
  });
});

// ---------- status, lessons, grades (worker side) ----------

describe("grammar mode: status and lessons", () => {
  test("stage puts the starred half after its level", () => {
    expect([stageOf(1, false), stageOf(1, true), stageOf(2, false), stageOf(2, true)]).toEqual([0, 1, 2, 3]);
  });

  test("a point in FSRS Review is solid, whatever the diagnostic said", () => {
    expect(statusOf({ status: "missing", tested: true }, 2)).toBe("solid");
    expect(statusOf(undefined, 2)).toBe("solid");
  });
  test("otherwise the diagnostic's verdict stands; a solid one that slipped is shaky", () => {
    expect(statusOf({ status: "missing", tested: true }, 1)).toBe("missing");
    expect(statusOf({ status: "shaky", tested: true }, null)).toBe("shaky");
    expect(statusOf({ status: "solid", tested: true }, 3)).toBe("shaky");
  });
  test("practised but never diagnosed is shaky; untouched is unknown", () => {
    expect(statusOf(undefined, 1)).toBe("shaky");
    expect(statusOf(undefined, null)).toBeNull();
  });

  test("diagnostic grades: the answer that settles a point as solid puts it into Review", () => {
    const now = new Date("2026-12-14T00:00:00Z");
    expect(diagGrade(false, false)).toBe("again");
    expect(diagGrade(true, false)).toBe("good");
    expect(diagGrade(true, true)).toBe("easy");
    // met point, right first time
    expect(cardState(applyRating(null, diagGrade(true, true), now).card)).toBe(2);
    // missed point, right twice
    const first = applyRating(null, diagGrade(true, false), now);
    expect(cardState(first.card)).toBe(1);
    expect(cardState(applyRating(first.card, diagGrade(true, true), now).card)).toBe(2);
    // a miss leaves it out of Review
    expect(cardState(applyRating(null, diagGrade(false, false), now).card)).not.toBe(2);
  });

  const note: Note = {
    title: "比: comparing",
    duo: "missed",
    structure: "A 比 B + adjective",
    explanation: "Says A is more … than B.",
    sentences: [{ tokens: [{ t: "他" }], en: "x" }],
    practice: ["a", "b", "c"].map((id) => ({ id, itemIds: [22094], type: "choice_gloss" as const, word: { t: "比" }, options: ["x", "y"], answer: "x" })),
    probes: [0, 1],
  };

  test("a lesson is the pattern card, then the practice, all credited to the pattern", () => {
    const ex = lessonExercises("tbcl-094", 22094, note);
    expect(ex.map((e) => e.type)).toEqual(["pattern_card", "choice_gloss", "choice_gloss", "choice_gloss"]);
    expect(ex.every((e) => e.itemIds.includes(22094))).toBe(true);
    const card = ex[0]!;
    expect(card.type === "pattern_card" && card.explanation).toContain("A 比 B + adjective");
    for (const e of ex) expect(Exercise.safeParse(e).success).toBe(true);
  });

  test("a review takes a different pair of items each time round", () => {
    expect(reviewExercises(note, 2, 0).map((e) => e.id)).toEqual(["a", "b"]);
    expect(reviewExercises(note, 2, 2).map((e) => e.id)).toEqual(["c", "a"]);
    expect(reviewExercises({ ...note, practice: [] }, 2, 0)).toEqual([]);
  });
});
