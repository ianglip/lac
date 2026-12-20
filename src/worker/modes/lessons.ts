// /api/lessons — the authored lesson path. Lessons are files in the repo
// (data/lessons), built into stored packs by scripts/build-lessons.ts; this
// route only reads the `lessons` table and records completion. The packs
// themselves are served by GET /api/pack/:id.
import { Hono } from "hono";
import { type AppEnv, ue } from "../env";

export const lessons = new Hono<AppEnv>();

// Shown in this order. When two tracks have a lesson at the same place, the
// earlier track's comes first in "next", so scenes and games alternate.
export const TRACKS = [
  { track: "life", title: "Conversations", blurb: "Real exchanges in Taiwan, one scene at a time: what you hear, what you say." },
  { track: "games", title: "Word games", blurb: "Fast vocabulary rounds — Taiwan's words, not the mainland's." },
  { track: "foundations", title: "Foundations", blurb: "One radical family at a time, from its oracle-bone origin to use." },
  { track: "grammar", title: "Grammar", blurb: "One gap at a time, from recognising to producing." },
] as const;
export type Track = (typeof TRACKS)[number]["track"];

/** Unit names per track (a unit without one is shown as "Unit n"). */
export const UNIT_TITLES: Partial<Record<Track, Record<number, string>>> = {
  life: {
    1: "Eating and drinking",
    2: "Getting around",
    3: "Meeting people",
    4: "Shopping and errands",
    5: "Everyday life",
  },
  games: {
    1: "Taiwan says it differently",
    2: "Theme rounds",
  },
};

export type LessonRow = {
  id: number;
  slug: string;
  track: string;
  unit: number;
  ord: number;
  title: string;
  focus: string | null;
  grammar: string | null;
  done_at: number | null;
  n: number | null; // exercises in the pack
};
export type LessonInfo = {
  id: number;
  slug: string;
  unit: number;
  ord: number;
  title: string;
  focus: string;
  grammar: string[];
  exercises: number;
  minutes: number;
  doneAt: number | null;
};
export type LessonPath = {
  tracks: Array<{
    track: Track;
    title: string;
    blurb: string;
    done: number;
    total: number;
    next: number | null; // first lesson on the track not yet done
    units: Array<{ unit: number; title: string | null; lessons: LessonInfo[] }>;
  }>;
  next: number | null; // the lesson to do now
};

const SECONDS_PER_EXERCISE = 20;
const list = (json: string | null): string[] => {
  try {
    const v: unknown = json ? JSON.parse(json) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** Rows → tracks → units → lessons. The overall next lesson is the earliest unfinished one across the tracks. */
export function pathOf(rows: LessonRow[]): LessonPath {
  const tracks = TRACKS.map((t) => {
    const mine = rows.filter((r) => r.track === t.track).sort((a, b) => a.unit - b.unit || a.ord - b.ord || a.id - b.id);
    const units = new Map<number, LessonInfo[]>();
    for (const r of mine) {
      const n = r.n ?? 0;
      const info: LessonInfo = {
        id: r.id,
        slug: r.slug,
        unit: r.unit,
        ord: r.ord,
        title: r.title,
        focus: r.focus ?? "",
        grammar: list(r.grammar),
        exercises: n,
        minutes: Math.max(1, Math.round((n * SECONDS_PER_EXERCISE) / 60)),
        doneAt: r.done_at,
      };
      units.set(r.unit, [...(units.get(r.unit) ?? []), info]);
    }
    return {
      ...t,
      done: mine.filter((r) => r.done_at !== null).length,
      total: mine.length,
      next: mine.find((r) => r.done_at === null)?.id ?? null,
      units: [...units.entries()].map(([unit, lessons]) => ({ unit, title: UNIT_TITLES[t.track]?.[unit] ?? null, lessons })),
    };
  });
  const candidates = tracks
    .map((t, i) => ({ i, row: rows.find((r) => r.id === t.next) }))
    .filter((c): c is { i: number; row: LessonRow } => c.row !== undefined)
    .sort((a, b) => a.row.unit - b.row.unit || a.row.ord - b.row.ord || a.i - b.i);
  return { tracks, next: candidates[0]?.row.id ?? null };
}

lessons.get("/", async (c) => {
  const env = ue(c);
  const rows = await env.DB.prepare(
    `SELECT l.id, l.slug, l.track, l.unit, l.ord, l.title, l.focus, l.grammar, d.done_at AS done_at,
            json_array_length(p.data, '$.exercises') AS n
       FROM lessons l JOIN packs p ON p.id = l.id
       LEFT JOIN lesson_done d ON d.lesson_id = l.id AND d.user_id = ?`,
  )
    .bind(env.uid)
    .all<LessonRow>();
  return c.json(pathOf(rows.results));
});

// Finishing a lesson. The first completion is the one kept: replaying does not move it.
lessons.post("/:id/done", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "bad id" }, 400);
  const env = ue(c);
  const lesson = await env.DB.prepare("SELECT id FROM lessons WHERE id = ?").bind(id).first<{ id: number }>();
  if (!lesson) return c.json({ error: "not found" }, 404);
  await env.DB.prepare("INSERT INTO lesson_done (user_id, lesson_id) VALUES (?, ?) ON CONFLICT(user_id, lesson_id) DO NOTHING")
    .bind(env.uid, id)
    .run();
  const row = await env.DB.prepare("SELECT done_at FROM lesson_done WHERE user_id = ? AND lesson_id = ?")
    .bind(env.uid, id)
    .first<{ done_at: number }>();
  if (!row) return c.json({ error: "not found" }, 404);
  return c.json({ ok: true, doneAt: row.done_at });
});
