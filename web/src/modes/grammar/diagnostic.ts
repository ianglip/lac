// The grammar diagnostic: which point to ask next, when to stop, and what the
// answers say about each point. Pure functions of (points, answers) — no clock,
// no randomness — so a run can be replayed and tested.
//
// How it decides:
//  - A point Duolingo has probably taught ("met") is assumed known. A sample of
//    them is asked; one right answer confirms a point. A miss asks the point's
//    second probe (right → shaky, wrong → missing) and pulls two more "met"
//    points into the sample.
//  - A point Duolingo has probably not taught ("missed") is assumed unknown: a
//    miss settles it as missing in one question, and it takes two right answers
//    to call it solid (one right, one wrong → shaky). A lucky guess on a
//    three-option question does not hide a gap.
//  - "I don't know" always settles the point as missing.
//  - The run opens with a few "met" points, then asks five "missed" points for
//    every "met" one. "Missed" points are taken evenly across the levels, so a
//    ten-minute run samples the whole list instead of stopping halfway up.
//  - It stops after MAX_QUESTIONS or MAX_MS, when nothing is left to ask, or —
//    for "missed" points — after CEILING misses in a row.
//  - Points never asked keep an assumed status (tested: false): "missed" ones
//    count as missing; "met" ones follow how the sampled "met" points went.

export type Status = "solid" | "shaky" | "missing";
export type Duo = "met" | "missed";

export type DiagPoint = {
  key: string;
  n: number; // TBCL number: the order of the list
  stage: number; // 0 level 1 · 1 level 1* · 2 level 2 · 3 level 2*
  duo: Duo;
  probes: number; // quick questions available for this point
};

export type Answer = { key: string; probe: number; correct: boolean; idk?: boolean; ms?: number };
export type Verdict = { status: Status; tested: boolean };
export type Verdicts = Record<string, Verdict>;

export const LIMITS = {
  /** A run never asks more than this. */
  maxQuestions: 50,
  /** About ten minutes; a point already half asked is still finished. */
  maxMs: 10 * 60_000,
  /** "Met" points asked before anything else. */
  warmup: 4,
  /** After the warm-up: this many "missed" points, then one "met" point. */
  missedPerMet: 5,
  /** One "met" point in this many is sampled. */
  metStep: 4,
  /** A missed "met" point adds this many more to the sample. */
  expand: 2,
  /** This many "missed" points in a row settled as missing ends the search for more. */
  ceiling: 6,
};

type Resolution = { status: Status | null; nextProbe: number | null };

/** What one point's answers (in the order given) say so far. */
export function resolve(point: DiagPoint, answers: Answer[]): Resolution {
  const [first, second] = answers;
  if (!first) return { status: null, nextProbe: 0 };
  const canAskAgain = point.probes > 1;
  if (point.duo === "met") {
    if (first.correct) return { status: "solid", nextProbe: null };
    if (first.idk || !canAskAgain) return { status: "missing", nextProbe: null };
    if (!second) return { status: null, nextProbe: 1 };
    return { status: second.correct ? "shaky" : "missing", nextProbe: null };
  }
  if (!first.correct) return { status: "missing", nextProbe: null };
  if (!canAskAgain) return { status: "solid", nextProbe: null };
  if (!second) return { status: null, nextProbe: 1 };
  return { status: second.correct ? "solid" : "shaky", nextProbe: null };
}

function byKey(answers: Answer[]): Map<string, Answer[]> {
  const out = new Map<string, Answer[]>();
  for (const a of answers) out.set(a.key, [...(out.get(a.key) ?? []), a]);
  return out;
}

/** "Missed" points spread evenly over the levels: each level's points are spaced along the same 0–1 line. */
export function missedOrder(points: DiagPoint[]): DiagPoint[] {
  const stages = new Map<number, DiagPoint[]>();
  for (const p of points) if (p.duo === "missed") stages.set(p.stage, [...(stages.get(p.stage) ?? []), p]);
  const placed: Array<{ at: number; p: DiagPoint }> = [];
  for (const group of stages.values()) {
    group.sort((a, b) => a.n - b.n);
    group.forEach((p, i) => placed.push({ at: (i + 0.5) / group.length, p }));
  }
  return placed.sort((a, b) => a.at - b.at || a.p.n - b.p.n).map((x) => x.p);
}

/** The "met" points to ask: every metStep-th, plus the neighbours of any that went wrong. */
export function metSample(points: DiagPoint[], answers: Answer[], limits = LIMITS): DiagPoint[] {
  const met = points.filter((p) => p.duo === "met").sort((a, b) => a.n - b.n);
  const sample = met.filter((_, i) => i % limits.metStep === 0);
  const given = byKey(answers);
  // In the order the misses happened, so the plan only ever grows at its end.
  const missedKeys: string[] = [];
  for (const a of answers) {
    const p = met.find((m) => m.key === a.key);
    if (!p || missedKeys.includes(a.key)) continue;
    const r = resolve(p, given.get(a.key) ?? []);
    if (!a.correct || (r.status && r.status !== "solid")) missedKeys.push(a.key);
  }
  for (const key of missedKeys) {
    const at = met.findIndex((m) => m.key === key);
    // Nearest neighbours first: after, before, two after, two before …
    const near = [1, -1, 2, -2, 3, -3, 4, -4].map((d) => met[at + d]).filter((p): p is DiagPoint => Boolean(p));
    let added = 0;
    for (const p of near) {
      if (added >= limits.expand) break;
      if (sample.includes(p)) continue;
      sample.push(p);
      added++;
    }
  }
  return sample;
}

/** Has the run hit its ceiling: the last `ceiling` settled "missed" points all missing? */
export function hitCeiling(points: DiagPoint[], answers: Answer[], limits = LIMITS): boolean {
  const given = byKey(answers);
  const settled: Status[] = [];
  const seen = new Set<string>();
  for (const a of answers) {
    if (seen.has(a.key)) continue;
    const p = points.find((x) => x.key === a.key);
    if (!p || p.duo !== "missed") continue;
    const r = resolve(p, given.get(a.key) ?? []);
    if (!r.status) continue;
    seen.add(a.key);
    settled.push(r.status);
  }
  return settled.length >= limits.ceiling && settled.slice(-limits.ceiling).every((s) => s === "missing");
}

/** The order points are first asked in: a "met" warm-up, then `missedPerMet` "missed" per "met". */
export function plan(points: DiagPoint[], answers: Answer[], limits = LIMITS): DiagPoint[] {
  const met = metSample(points, answers, limits);
  const missed = hitCeiling(points, answers, limits)
    ? missedOrder(points).filter((p) => answers.some((a) => a.key === p.key)) // keep what was asked, drop the rest
    : missedOrder(points);
  const out: DiagPoint[] = met.slice(0, limits.warmup);
  let m = limits.warmup;
  let x = 0;
  while (m < met.length || x < missed.length) {
    for (let i = 0; i < limits.missedPerMet && x < missed.length; i++) out.push(missed[x++]!);
    if (m < met.length) out.push(met[m++]!);
  }
  return out;
}

export type Question = { key: string; probe: number };

/**
 * The next question, or null when the run is over.
 * `points` are the ones this run may ask (leave out what an earlier run already tested).
 */
export function nextQuestion(points: DiagPoint[], answers: Answer[], elapsedMs: number, limits = LIMITS): Question | null {
  const given = byKey(answers);
  // A point waiting for its second probe is finished first, even past the limits.
  for (const a of answers) {
    const p = points.find((x) => x.key === a.key);
    if (!p) continue;
    const r = resolve(p, given.get(p.key) ?? []);
    if (!r.status && r.nextProbe !== null && r.nextProbe > 0) return { key: p.key, probe: r.nextProbe };
  }
  if (answers.length >= limits.maxQuestions || elapsedMs >= limits.maxMs) return null;
  const next = plan(points, answers, limits).find((p) => !given.has(p.key));
  return next ? { key: next.key, probe: 0 } : null;
}

/**
 * Every point's status after a run. `prior` holds the verdicts of earlier runs:
 * a point tested then and not asked now keeps its verdict.
 */
export function verdicts(points: DiagPoint[], answers: Answer[], prior: Verdicts = {}): Verdicts {
  const given = byKey(answers);
  const out: Verdicts = {};
  for (const p of points) {
    const mine = given.get(p.key);
    if (mine?.length) {
      // Asked once, second probe never reached: one answer is not enough to call it either way.
      out[p.key] = { status: resolve(p, mine).status ?? "shaky", tested: true };
    } else if (prior[p.key]?.tested) {
      out[p.key] = prior[p.key]!;
    }
  }
  // "Met" points never asked follow the ones that were.
  const metTested = points.filter((p) => p.duo === "met" && out[p.key]);
  const solid = metTested.filter((p) => out[p.key]!.status === "solid").length;
  const ratio = metTested.length ? solid / metTested.length : 1;
  const assumedMet: Status = ratio >= 0.75 ? "solid" : ratio >= 0.4 ? "shaky" : "missing";
  for (const p of points) {
    if (!out[p.key]) out[p.key] = { status: p.duo === "met" ? assumedMet : "missing", tested: false };
  }
  return out;
}

export function tally(v: Verdicts): Record<Status, number> & { tested: number } {
  const out = { solid: 0, shaky: 0, missing: 0, tested: 0 };
  for (const x of Object.values(v)) {
    out[x.status]++;
    if (x.tested) out.tested++;
  }
  return out;
}
