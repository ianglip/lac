// Recording answers: the attempt log, the error bank, FSRS mastery, and the
// day's activity. One code path for the session player (one attempt at a
// time) and for timed modes that post a whole run at the end.
import { applyRating, GRADES, type Grade, initSeen } from "../../shared/srs";
import type { UEnv } from "./env";
import { checkMilestones, recordActivity } from "./progress";

export type AttemptInput = {
  packId?: number | null;
  exerciseId?: string;
  exerciseType: string;
  itemIds: number[];
  correct: boolean;
  /** Finer grade for a right answer (timed modes: fast = easy, slow = hard). Wrong is always "again". */
  grade?: Grade;
  /** A teaching card: first sight only initializes the item, re-reading changes nothing, no XP. */
  card?: boolean;
  /** XP for this answer; defaults to 10 right / 2 wrong. */
  xp?: number;
  detail?: Record<string, unknown>;
};

const STATEMENTS_PER_BATCH = 60;

/** Record answers in order. Returns the milestone keys newly reached and the XP credited. */
export async function recordAttempts(
  env: UEnv,
  attempts: AttemptInput[],
  opts: { seconds?: number; now?: Date } = {},
): Promise<{ milestones: string[]; xp: number }> {
  if (attempts.length === 0) return { milestones: [], xp: 0 };
  const now = opts.now ?? new Date();

  // Current mastery of every item touched; then carried forward in memory so an
  // item answered twice in one run is rated twice, in order.
  const allIds = [...new Set(attempts.flatMap((a) => a.itemIds))].filter((n) => Number.isInteger(n));
  const state = new Map<number, string | null>();
  for (let i = 0; i < allIds.length; i += 80) {
    const part = allIds.slice(i, i + 80);
    const rows = await env.DB.prepare(
      `SELECT item_id, state FROM mastery WHERE user_id = ? AND item_id IN (${part.map(() => "?").join(",")})`,
    )
      .bind(env.uid, ...part)
      .all<{ item_id: number; state: string }>();
    for (const r of rows.results) state.set(r.item_id, r.state);
  }

  const stmts: D1PreparedStatement[] = [];
  let xp = 0;
  let cards = 0;
  let correct = 0;
  let learned = false;
  for (const a of attempts) {
    const itemIds = a.itemIds.filter((n) => Number.isInteger(n));
    stmts.push(
      env.DB.prepare("INSERT INTO attempts (user_id, pack_id, item_id, exercise_type, correct, detail) VALUES (?,?,?,?,?,?)").bind(
        env.uid,
        a.packId ?? null,
        itemIds[0] ?? null,
        a.exerciseType,
        a.correct ? 1 : 0,
        JSON.stringify({ exerciseId: a.exerciseId, ...(a.card ? { card: true } : {}), ...(a.detail ?? {}) }),
      ),
    );
    for (const itemId of itemIds) {
      if (!a.correct) {
        stmts.push(
          env.DB.prepare(
            "INSERT INTO error_bank (user_id, item_id, exercise_type, count, last_at) VALUES (?,?,?,1,unixepoch()) " +
              "ON CONFLICT(user_id, item_id, exercise_type) DO UPDATE SET count = count + 1, last_at = unixepoch()",
          ).bind(env.uid, itemId, a.exerciseType),
        );
      }
      const prev = state.get(itemId) ?? null;
      if (a.card && prev) continue; // re-reading a card doesn't reschedule
      const grade: Grade = !a.correct ? "again" : a.grade && GRADES.includes(a.grade) && a.grade !== "again" ? a.grade : "good";
      const next = a.card ? initSeen(now) : applyRating(prev, grade, now);
      state.set(itemId, next.card);
      stmts.push(
        env.DB.prepare(
          "INSERT INTO mastery (user_id, item_id, state, due_at, last_review_at, source) VALUES (?,?,?,?,unixepoch(),'session') " +
            "ON CONFLICT(user_id, item_id) DO UPDATE SET state=excluded.state, due_at=excluded.due_at, last_review_at=unixepoch()",
        ).bind(env.uid, itemId, next.card, next.dueAt),
      );
    }
    if (!a.card) {
      xp += a.xp ?? (a.correct ? 10 : 2);
      cards += 1;
      if (a.correct) correct += 1;
      if (a.correct && itemIds.length > 0) learned = true;
    }
  }
  for (let i = 0; i < stmts.length; i += STATEMENTS_PER_BATCH) {
    await env.DB.batch(stmts.slice(i, i + STATEMENTS_PER_BATCH));
  }

  // Streak, XP and splits. Teaching cards are exposure, not work.
  if (cards > 0 || opts.seconds) await recordActivity(env, { xp, cards, correct, seconds: opts.seconds });
  return { milestones: learned ? await checkMilestones(env) : [], xp };
}
