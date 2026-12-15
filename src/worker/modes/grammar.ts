// /api/grammar — find and fill grammar gaps. Mounted from src/worker/index.ts.
//
// The points are Taiwan's official TBCL grammar list, levels 1–2* (items of kind
// `pattern`, id 22000 + TBCL number). What the mode teaches about each — English
// title, explanation, structure, examples, graded practice — is authored in
// data/grammar and reaches the item's `data` through data/seed/grammar-notes.json.
//
// A point's status (solid / shaky / missing) comes from two places: the
// diagnostic's verdict, saved in settings, and the point's FSRS state in
// `mastery`, which every lesson and review answer moves. Once a point reaches
// FSRS Review it is solid, whatever the diagnostic said.
import { Hono } from "hono";
import type { Exercise, Sentence, Token } from "../../../shared/schemas";
import { applyRating, cardState, type Grade } from "../../../shared/srs";
import { recordAttempts, type AttemptInput } from "../attempts";
import { type AppEnv, type Env, ue, type UEnv } from "../env";
import { drillPack, getSetting, selectIn, setSetting } from "../lib";

export const grammar = new Hono<AppEnv>();

/** Levels 1 and 2 with their starred halves: the scope for now. */
export const MAX_LEVEL = 2;
const DIAG_KEY = "grammar.diag";
/** Points per "fill the next gaps" session. */
const LESSON_POINTS = 3;
/** Points per grammar review session, and questions asked about each. */
const REVIEW_POINTS = 8;
const REVIEW_ITEMS = 2;

export type Status = "solid" | "shaky" | "missing";
export type Verdict = { status: Status; tested: boolean };
type Diag = { at: number; runs: number; verdicts: Record<string, Verdict> };
type Rich = Array<string | Token>;

/** The authored fields of a pattern item's `data` (see scripts/build-grammar.ts). */
export type Note = {
  title: string;
  duo: "met" | "missed";
  structure: string;
  explanation: string;
  rich?: { structure: Rich; explanation: Rich };
  sentences: Sentence[];
  practice: Exercise[];
  probes: number[];
};

/** 0 level 1 · 1 level 1* · 2 level 2 · 3 level 2*. */
export const stageOf = (level: number, star: boolean): number => (level - 1) * 2 + (star ? 1 : 0);

/**
 * A point's status from the diagnostic's verdict and its FSRS state
 * (null no card · 1 learning · 2 review · 3 relearning). Null: never diagnosed, never practised.
 */
export function statusOf(verdict: Verdict | undefined, fsrs: number | null): Status | null {
  if (fsrs === 2) return "solid";
  // Called solid once, but the card has since slipped out of Review.
  if (verdict) return verdict.status === "solid" ? "shaky" : verdict.status;
  return fsrs === 1 || fsrs === 3 ? "shaky" : null;
}

/** One point as a lesson: the pattern card, then its practice. */
export function lessonExercises(key: string, id: number, note: Note): Exercise[] {
  const card: Exercise = {
    id: `${key}-card`,
    itemIds: [id],
    type: "pattern_card",
    title: note.title,
    explanation: `${note.structure} — ${note.explanation}`,
    examples: note.sentences.slice(0, 4),
  };
  return [card, ...note.practice];
}

/** `count` practice items of a point for a review, starting somewhere new each time. */
export function reviewExercises(note: Note, count: number, turn: number): Exercise[] {
  const n = note.practice.length;
  if (n === 0) return [];
  return Array.from({ length: Math.min(count, n) }, (_, i) => note.practice[(turn + i) % n]!);
}

/**
 * FSRS grade for one diagnostic answer. A miss is "again"; a right answer is
 * "good", and "easy" when it is the one that settles the point as solid — that
 * puts the card straight into Review, so the point counts as known.
 */
export function diagGrade(correct: boolean, settlesSolid: boolean): Grade {
  return !correct ? "again" : settlesSolid ? "easy" : "good";
}

// ---------- data ----------

type ListRow = {
  id: number;
  key: string;
  zh: string | null;
  n: number;
  level: number;
  star: number | null;
  title: string | null;
  duo: "met" | "missed" | null;
  structure: string | null;
  mstate: string | null;
  msource: string | null;
  dueAt: number | null;
};

/** Has the point actually been answered — in a lesson, a review or a diagnostic? A card the diagnostic seeded on an assumption does not count. */
const practised = (r: { mstate: string | null; msource: string | null }): boolean => {
  if (fsrsOf(r) === null) return false;
  if (r.msource !== "placement") return true;
  try {
    return ((JSON.parse(r.mstate!) as { reps?: number }).reps ?? 0) > 1;
  } catch {
    return false;
  }
};

const fsrsOf = (r: { mstate: string | null; msource: string | null }): number | null =>
  r.mstate && r.msource !== "skipped" ? cardState(r.mstate) || null : null;

async function listRows(env: UEnv): Promise<ListRow[]> {
  const res = await env.DB.prepare(
    `SELECT i.id, i.trad key, i.gloss zh,
            json_extract(i.data, '$.n') n, json_extract(i.data, '$.level') level, json_extract(i.data, '$.star') star,
            json_extract(i.data, '$.title') title, json_extract(i.data, '$.duo') duo,
            json_extract(i.data, '$.structure') structure,
            m.state mstate, m.source msource, m.due_at dueAt
     FROM items i LEFT JOIN mastery m ON m.item_id = i.id AND m.user_id = ?
     WHERE i.kind = 'pattern' AND json_extract(i.data, '$.level') <= ?
     ORDER BY json_extract(i.data, '$.n')`,
  )
    .bind(env.uid, MAX_LEVEL)
    .all<ListRow>();
  return res.results;
}

type FullRow = { id: number; key: string; zh: string | null; data: string | null };

async function fullRows(env: Env, keys: string[]): Promise<Map<string, { id: number; zh: string; note: Note; data: Record<string, unknown> }>> {
  const rows = await selectIn<FullRow>(
    env,
    (holes) => `SELECT id, trad key, gloss zh, data FROM items WHERE kind = 'pattern' AND trad IN (${holes})`,
    keys,
  );
  const out = new Map<string, { id: number; zh: string; note: Note; data: Record<string, unknown> }>();
  for (const r of rows) {
    let data: Record<string, unknown> = {};
    try {
      data = r.data ? (JSON.parse(r.data) as Record<string, unknown>) : {};
    } catch {
      // leave it empty: the point shows as not written
    }
    const note = data as unknown as Note;
    if (!note.title || !Array.isArray(note.practice) || !Array.isArray(note.sentences)) continue;
    out.set(r.key, { id: r.id, zh: r.zh ?? "", note, data });
  }
  return out;
}

export type PointSummary = {
  key: string;
  id: number;
  n: number;
  level: number;
  star: boolean;
  stage: number;
  zh: string; // the official Chinese title
  title: string | null; // English title; null until the notes are seeded
  duo: "met" | "missed" | null;
  structure: string | null;
  status: Status | null;
  tested: boolean;
  due: boolean;
};

type Overview = {
  points: PointSummary[];
  counts: { solid: number; shaky: number; missing: number; unknown: number; total: number };
  diagnostic: { at: number; runs: number; untested: number } | null;
  due: number;
  nextGaps: string[];
};

async function overview(env: UEnv): Promise<Overview> {
  const [rows, diag] = await Promise.all([listRows(env), getSetting<Diag>(env, DIAG_KEY)]);
  const now = Math.floor(Date.now() / 1000);
  const points = rows.map((r): PointSummary => {
    const verdict = diag?.verdicts[r.key];
    const fsrs = fsrsOf(r);
    return {
      key: r.key,
      id: r.id,
      n: r.n,
      level: r.level,
      star: Boolean(r.star),
      stage: stageOf(r.level, Boolean(r.star)),
      zh: r.zh ?? "",
      title: r.title,
      duo: r.duo,
      structure: r.structure,
      status: statusOf(verdict, fsrs),
      // Practising a point is a test of it too.
      tested: Boolean(verdict?.tested) || practised(r),
      due: fsrs !== null && r.dueAt !== null && r.dueAt <= now,
    };
  });
  const counts = { solid: 0, shaky: 0, missing: 0, unknown: 0, total: points.length };
  for (const p of points) counts[p.status ?? "unknown"]++;
  const gaps = points.filter((p) => p.title && p.status !== "solid");
  return {
    points,
    counts,
    diagnostic: diag && diag.runs > 0 ? { at: diag.at, runs: diag.runs, untested: points.filter((p) => !p.tested).length } : null,
    due: points.filter((p) => p.due).length,
    nextGaps: gaps.slice(0, LESSON_POINTS).map((p) => p.key),
  };
}

// ---------- routes ----------

grammar.get("/", async (c) => c.json(await overview(ue(c))));

// One point in full, for the catalogue.
grammar.get("/point/:key", async (c) => {
  const key = c.req.param("key");
  const row = (await fullRows(c.env, [key])).get(key);
  if (!row) return c.json({ error: "not found" }, 404);
  const { note, data } = row;
  return c.json({
    key,
    id: row.id,
    zh: row.zh,
    n: data.n,
    level: data.level,
    star: Boolean(data.star),
    title: note.title,
    duo: note.duo,
    structure: note.structure,
    explanation: note.explanation,
    rich: note.rich ?? null,
    sentences: note.sentences,
    practice: note.practice.length,
  });
});

// The diagnostic's question bank: two quick probes per point, and what earlier runs found.
grammar.get("/diagnostic", async (c) => {
  const env = ue(c);
  const res = await env.DB.prepare(
    `SELECT i.id, i.trad key, json_extract(i.data, '$.n') n, json_extract(i.data, '$.level') level,
            json_extract(i.data, '$.star') star, json_extract(i.data, '$.duo') duo,
            json_extract(i.data, '$.title') title, json_extract(i.data, '$.practice') practice,
            json_extract(i.data, '$.probes') probes
     FROM items i
     WHERE i.kind = 'pattern' AND json_extract(i.data, '$.level') <= ? AND json_extract(i.data, '$.title') IS NOT NULL
     ORDER BY json_extract(i.data, '$.n')`,
  )
    .bind(MAX_LEVEL)
    .all<{ id: number; key: string; n: number; level: number; star: number | null; duo: "met" | "missed"; title: string; practice: string; probes: string | null }>();
  const points = res.results.flatMap((r) => {
    try {
      const practice = JSON.parse(r.practice) as Exercise[];
      const idx = r.probes ? (JSON.parse(r.probes) as number[]) : [];
      const probes = idx.slice(0, 2).flatMap((i) => (practice[i] ? [practice[i]!] : []));
      if (probes.length === 0) return [];
      return [{ key: r.key, id: r.id, n: r.n, stage: stageOf(r.level, Boolean(r.star)), duo: r.duo, title: r.title, probes }];
    } catch {
      return [];
    }
  });
  // What is already known about each point: the verdicts of earlier runs, and
  // anything practised since — a later run asks only what is left.
  const [diag, rows] = await Promise.all([getSetting<Diag>(env, DIAG_KEY), listRows(env)]);
  const prior: Record<string, Verdict> = { ...(diag?.verdicts ?? {}) };
  for (const r of rows) {
    if (prior[r.key]?.tested || !practised(r)) continue;
    prior[r.key] = { status: statusOf(prior[r.key], fsrsOf(r)) ?? "shaky", tested: true };
  }
  return c.json({ points, prior });
});

// A finished diagnostic run: the answers given and the verdicts they lead to
// (worked out on the device by web/src/modes/grammar/diagnostic.ts).
grammar.post("/diagnostic", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    answers?: Array<{ key: string; probe: number; correct: boolean; idk?: boolean; type?: string }>;
    verdicts?: Record<string, Verdict>;
    seconds?: number;
  } | null;
  if (!body?.verdicts || !Array.isArray(body.answers)) return c.json({ error: "answers and verdicts required" }, 400);
  const env = ue(c);
  const rows = await listRows(env);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const STATUSES: Status[] = ["solid", "shaky", "missing"];
  const verdicts: Record<string, Verdict> = {};
  const asked = new Set(body.answers.map((a) => a.key));
  for (const [key, v] of Object.entries(body.verdicts)) {
    const row = byKey.get(key);
    if (!row || !STATUSES.includes(v?.status)) continue;
    // No assumptions about a point that has been practised: its card speaks for it.
    if (v.tested !== true && practised(row)) continue;
    verdicts[key] = { status: v.status, tested: v.tested === true };
  }

  // Every answer goes into the attempt log and FSRS, like any other answer.
  const answers = body.answers.filter((a) => byKey.has(a.key) && typeof a.correct === "boolean");
  const lastOf = new Map(answers.map((a, i) => [a.key, i]));
  const attempts: AttemptInput[] = answers.map((a, i) => ({
    exerciseId: `diag-${a.key}-${a.probe}`,
    exerciseType: a.type === "cloze" ? "cloze" : "pick",
    itemIds: [byKey.get(a.key)!.id],
    correct: a.correct,
    grade: diagGrade(a.correct, lastOf.get(a.key) === i && verdicts[a.key]?.status === "solid"),
    detail: { diagnostic: true, ...(a.idk ? { idk: true } : {}) },
  }));
  const { milestones } = await recordAttempts(env, attempts, { seconds: body.seconds });

  // A point assumed solid without being asked gets a Review card of its own, so it
  // counts as known and still comes back for review, where the assumption is checked.
  const now = new Date();
  const seeds = rows
    .filter((r) => verdicts[r.key]?.status === "solid" && !asked.has(r.key) && !r.mstate)
    .map((r) => {
      const next = applyRating(null, "easy", now);
      return env.DB.prepare(
        "INSERT INTO mastery (user_id, item_id, state, due_at, last_review_at, source) VALUES (?,?,?,?,unixepoch(),'placement') ON CONFLICT(user_id, item_id) DO NOTHING",
      ).bind(env.uid, r.id, next.card, next.dueAt);
    });
  for (let i = 0; i < seeds.length; i += 50) await env.DB.batch(seeds.slice(i, i + 50));

  const before = await getSetting<Diag>(env, DIAG_KEY);
  await setSetting(env, DIAG_KEY, { at: Date.now(), runs: (before?.runs ?? 0) + 1, verdicts } satisfies Diag);
  return c.json({ ...(await overview(env)), milestones });
});

// Forget the diagnostic's verdicts (progress made in lessons stays).
grammar.delete("/diagnostic", async (c) => {
  const env = ue(c);
  await env.DB.prepare("DELETE FROM settings WHERE user_id = ? AND key = ?").bind(env.uid, DIAG_KEY).run();
  return c.json(await overview(env));
});

// A gap lesson: the given points, or the next gaps in level order.
grammar.post("/lesson", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { keys?: string[] } | null;
  const keys = (body?.keys?.length ? body.keys : (await overview(ue(c))).nextGaps).slice(0, 6);
  if (keys.length === 0) return c.json({ empty: true });
  const rows = await fullRows(c.env, keys);
  const exercises: Exercise[] = [];
  const titles: string[] = [];
  for (const key of keys) {
    const row = rows.get(key);
    if (!row) continue;
    exercises.push(...lessonExercises(key, row.id, row.note));
    titles.push(row.note.title);
  }
  if (exercises.length === 0) return c.json({ empty: true });
  const title = titles.length === 1 ? `Grammar · ${titles[0]}` : `Grammar · ${titles.length} points`;
  return c.json({ pack: drillPack(title, exercises), keys, titles });
});

/** Practice for the grammar points that are due, most overdue first. Null when none are. */
export async function buildGrammarReview(env: UEnv, limit = REVIEW_POINTS): Promise<{ exercises: Exercise[]; keys: string[] } | null> {
  const due = await env.DB.prepare(
    `SELECT i.trad key, json_extract(m.state, '$.reps') reps
     FROM mastery m JOIN items i ON i.id = m.item_id
     WHERE m.user_id = ? AND i.kind = 'pattern' AND m.due_at <= unixepoch() AND COALESCE(m.source, '') != 'skipped'
       AND json_extract(i.data, '$.title') IS NOT NULL
     ORDER BY m.due_at LIMIT ?`,
  )
    .bind(env.uid, limit)
    .all<{ key: string; reps: number | null }>();
  if (due.results.length === 0) return null;
  const rows = await fullRows(env, due.results.map((r) => r.key));
  const exercises: Exercise[] = [];
  const keys: string[] = [];
  for (const d of due.results) {
    const row = rows.get(d.key);
    if (!row) continue;
    // A different pair each time the point comes round.
    exercises.push(...reviewExercises(row.note, REVIEW_ITEMS, (d.reps ?? 0) * REVIEW_ITEMS));
    keys.push(d.key);
  }
  return exercises.length ? { exercises, keys } : null;
}

grammar.post("/review", async (c) => {
  const built = await buildGrammarReview(ue(c));
  if (!built) return c.json({ empty: true });
  return c.json({ pack: drillPack(`Grammar review · ${built.keys.length} points`, built.exercises), keys: built.keys });
});

// Overrule the diagnostic for one point: "I know this" / "teach me this".
grammar.post("/status", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { key?: string; status?: Status } | null;
  if (!body?.key || (body.status !== "solid" && body.status !== "missing")) return c.json({ error: "key and status (solid | missing) required" }, 400);
  const env = ue(c);
  const row = await env.DB.prepare(
    `SELECT i.id, m.state mstate, m.source msource FROM items i LEFT JOIN mastery m ON m.item_id = i.id AND m.user_id = ?
     WHERE i.kind = 'pattern' AND i.trad = ?`,
  )
    .bind(env.uid, body.key)
    .first<{ id: number; mstate: string | null; msource: string | null }>();
  if (!row) return c.json({ error: "not found" }, 404);
  const prev = row.mstate && row.msource !== "skipped" && cardState(row.mstate) ? row.mstate : null;
  if (body.status === "solid" || prev) {
    // Known: straight to Review. Not known: a lapse, so the card leaves Review.
    const next = applyRating(prev, body.status === "solid" ? "easy" : "again", new Date());
    await env.DB.prepare(
      "INSERT INTO mastery (user_id, item_id, state, due_at, last_review_at, source) VALUES (?,?,?,?,unixepoch(),'placement') " +
        "ON CONFLICT(user_id, item_id) DO UPDATE SET state=excluded.state, due_at=excluded.due_at, last_review_at=unixepoch()",
    )
      .bind(env.uid, row.id, next.card, next.dueAt)
      .run();
  }
  const diag = (await getSetting<Diag>(env, DIAG_KEY)) ?? { at: Date.now(), runs: 0, verdicts: {} };
  diag.verdicts[body.key] = { status: body.status, tested: true };
  await setSetting(env, DIAG_KEY, diag);
  return c.json(await overview(env));
});
