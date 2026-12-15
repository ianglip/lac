// Cross-mode progress: what is known per kind, the daily streak and XP, and
// the speedrun splits. Every graded attempt and every timed run feeds this.
import { reachedKeys, type KindCounts } from "../../shared/milestones";
import type { UEnv } from "./env";

/** Calendar day in Taiwan (the streak rolls over at Taipei midnight). */
export function taipeiDay(at: Date = new Date()): string {
  return new Date(at.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

export async function recordActivity(
  env: UEnv,
  a: { xp?: number; cards?: number; correct?: number; seconds?: number },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO daily (user_id, day, xp, cards, correct, seconds) VALUES (?6, ?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(user_id, day) DO UPDATE SET xp = xp + ?2, cards = cards + ?3,
       correct = correct + ?4, seconds = seconds + ?5`,
  )
    .bind(taipeiDay(), a.xp ?? 0, a.cards ?? 0, a.correct ?? 0, Math.round(a.seconds ?? 0), env.uid)
    .run();
}

/** Items per kind in FSRS Review state (ts-fsrs State.Review = 2), skipped excluded. */
export async function knownCounts(env: UEnv): Promise<Record<string, number>> {
  const rows = await env.DB.prepare(
    `SELECT i.kind kind, count(*) n FROM mastery m JOIN items i ON i.id = m.item_id
     WHERE m.user_id = ? AND COALESCE(m.source, '') != 'skipped' AND json_extract(m.state, '$.state') = 2
     GROUP BY i.kind`,
  )
    .bind(env.uid)
    .all<{ kind: string; n: number }>();
  return Object.fromEntries(rows.results.map((r) => [r.kind, r.n]));
}

/** Record any milestone newly reached; returns the keys that were new. */
export async function checkMilestones(env: UEnv): Promise<string[]> {
  const reached = reachedKeys((await knownCounts(env)) as KindCounts);
  if (reached.length === 0) return [];
  const have = await env.DB.prepare("SELECT key FROM milestones WHERE user_id = ?").bind(env.uid).all<{ key: string }>();
  const seen = new Set(have.results.map((r) => r.key));
  const fresh = reached.filter((k) => !seen.has(k));
  if (fresh.length > 0) {
    await env.DB.batch(
      fresh.map((k) => env.DB.prepare("INSERT OR IGNORE INTO milestones (user_id, key) VALUES (?, ?)").bind(env.uid, k)),
    );
  }
  return fresh;
}

export type Progress = {
  known: Record<string, number>; // per kind, FSRS Review state
  seen: Record<string, number>; // per kind, met at least once
  totals: Record<string, number>; // per kind, in the lexicon
  due: number;
  streak: number; // consecutive days with activity, ending today or yesterday
  today: { xp: number; cards: number; correct: number; seconds: number };
  xp: number; // all-time
  milestones: Array<{ key: string; reachedAt: number }>;
  startedAt: number | null; // first ever attempt — the speedrun clock
};

export async function getProgress(env: UEnv): Promise<Progress> {
  const u = env.uid;
  const [known, seenRows, totalRows, due, days, xp, ms, first] = await Promise.all([
    knownCounts(env),
    env.DB.prepare(
      `SELECT i.kind kind, count(*) n FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND COALESCE(m.source, '') != 'skipped' GROUP BY i.kind`,
    )
      .bind(u)
      .all<{ kind: string; n: number }>(),
    env.DB.prepare("SELECT kind, count(*) n FROM items GROUP BY kind").all<{ kind: string; n: number }>(),
    env.DB.prepare("SELECT count(*) n FROM mastery WHERE user_id = ? AND due_at <= unixepoch()").bind(u).first<{ n: number }>(),
    env.DB.prepare("SELECT day, xp, cards, correct, seconds FROM daily WHERE user_id = ? ORDER BY day DESC LIMIT 400").bind(u).all<{
      day: string;
      xp: number;
      cards: number;
      correct: number;
      seconds: number;
    }>(),
    env.DB.prepare("SELECT COALESCE(sum(xp), 0) n FROM daily WHERE user_id = ?").bind(u).first<{ n: number }>(),
    env.DB.prepare("SELECT key, reached_at reachedAt FROM milestones WHERE user_id = ? ORDER BY reached_at").bind(u).all<{
      key: string;
      reachedAt: number;
    }>(),
    env.DB.prepare("SELECT min(at) n FROM attempts WHERE user_id = ?").bind(u).first<{ n: number | null }>(),
  ]);

  const active = new Set(days.results.filter((d) => d.cards > 0).map((d) => d.day));
  const today = taipeiDay();
  let streak = 0;
  // A streak survives until the end of the day after the last active one.
  let cursor = new Date(`${today}T00:00:00Z`);
  if (!active.has(today)) cursor = new Date(cursor.getTime() - 86_400_000);
  while (active.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor = new Date(cursor.getTime() - 86_400_000);
  }
  const t = days.results.find((d) => d.day === today);

  return {
    known,
    seen: Object.fromEntries(seenRows.results.map((r) => [r.kind, r.n])),
    totals: Object.fromEntries(totalRows.results.map((r) => [r.kind, r.n])),
    due: due?.n ?? 0,
    streak,
    today: { xp: t?.xp ?? 0, cards: t?.cards ?? 0, correct: t?.correct ?? 0, seconds: t?.seconds ?? 0 },
    xp: xp?.n ?? 0,
    milestones: ms.results,
    startedAt: first?.n ?? null,
  };
}
