// Review session builder: due FSRS items + top error-bank offenders become an
// auto-generated pack of choice exercises (no LLM involved).
import type { Exercise, Pack } from "../../shared/schemas";
import type { Env } from "./index";
import { getOrSynthesize } from "./tts-cache";

type ItemRow = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
};

/** Trim raw dictionary glosses for display: drop classifier refs and long parentheticals. */
export function cleanGloss(gloss: string): string {
  const cleaned = gloss
    .replace(/CL:[^,;/]+/g, "")
    .replace(/\([^)]{12,}\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;\s]+|[,;\s]+$/g, "")
    .trim();
  return cleaned.length > 0 ? cleaned : gloss;
}

export async function reviewSummary(env: Env): Promise<{ due: number; errors: number }> {
  const due = await env.DB.prepare(
    "SELECT count(*) n FROM mastery WHERE due_at <= unixepoch()",
  ).first<{ n: number }>();
  const errors = await env.DB.prepare(
    "SELECT count(DISTINCT item_id) n FROM error_bank",
  ).first<{ n: number }>();
  return { due: due?.n ?? 0, errors: errors?.n ?? 0 };
}

export async function buildReviewPack(env: Env): Promise<{ id: number; data: Pack } | null> {
  const due = (
    await env.DB.prepare(
      `SELECT i.id, i.trad, i.pinyin, i.zhuyin, i.gloss
       FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.due_at <= unixepoch() AND i.kind = 'word' AND i.gloss IS NOT NULL
       ORDER BY m.due_at LIMIT 12`,
    ).all<ItemRow>()
  ).results;

  const dueIds = due.map((r) => r.id);
  const errors = (
    await env.DB.prepare(
      `SELECT i.id, i.trad, i.pinyin, i.zhuyin, i.gloss
       FROM error_bank e JOIN items i ON i.id = e.item_id
       WHERE i.kind = 'word' AND i.gloss IS NOT NULL
         ${dueIds.length ? `AND i.id NOT IN (${dueIds.join(",")})` : ""}
         AND NOT EXISTS (SELECT 1 FROM mastery ms WHERE ms.item_id = i.id AND ms.source = 'skipped')
       ORDER BY e.count DESC, e.last_at DESC LIMIT 3`,
    ).all<ItemRow>()
  ).results;

  const targets = [...due, ...errors];
  if (targets.length === 0) return null;

  // Distractor pool: random elementary-ish words.
  const pool = (
    await env.DB.prepare(
      `SELECT id, trad, pinyin, zhuyin, gloss FROM items
       WHERE kind = 'word' AND gloss IS NOT NULL
         AND CAST(json_extract(data, '$.tocflBand') AS INTEGER) <= 4
       ORDER BY RANDOM() LIMIT 120`,
    ).all<ItemRow>()
  ).results;

  const exercises: Exercise[] = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]!;
    const distractors = pickDistractors(pool, t, 3, i);
    const token = { t: t.trad, p: t.pinyin ?? undefined, z: t.zhuyin ?? undefined, g: cleanGloss(t.gloss!) };
    if (i % 2 === 0) {
      let audio: string | undefined;
      try {
        audio = await getOrSynthesize(env, t.trad, "normal");
      } catch {
        audio = undefined; // review still works without audio
      }
      exercises.push({
        id: `rg${t.id}`,
        itemIds: [t.id],
        type: "choice_gloss",
        word: token,
        audio,
        options: shuffle([cleanGloss(t.gloss!), ...distractors.map((d) => cleanGloss(d.gloss!))], t.id),
        answer: cleanGloss(t.gloss!),
      });
    } else {
      exercises.push({
        id: `rw${t.id}`,
        itemIds: [t.id],
        type: "choice_word",
        gloss: cleanGloss(t.gloss!),
        options: shuffle(
          [token, ...distractors.map((d) => ({ t: d.trad, p: d.pinyin ?? undefined, z: d.zhuyin ?? undefined }))],
          t.id,
        ),
        answer: t.trad,
      });
    }
  }

  const pack: Pack = {
    version: 1,
    kind: "review",
    title: `Review · ${targets.length} items`,
    exercises,
  };
  const res = await env.DB.prepare(
    "INSERT INTO packs (kind, title, status, data) VALUES ('review', ?, 'ready', ?)",
  )
    .bind(pack.title, JSON.stringify(pack))
    .run();
  return { id: res.meta.last_row_id as number, data: pack };
}

function pickDistractors(pool: ItemRow[], target: ItemRow, n: number, salt: number): ItemRow[] {
  const out: ItemRow[] = [];
  let idx = (target.id * 7 + salt * 13) % Math.max(1, pool.length);
  let guard = 0;
  while (out.length < n && guard++ < pool.length * 2) {
    const cand = pool[idx % pool.length]!;
    idx++;
    if (cand.id === target.id) continue;
    if (cand.gloss === target.gloss || cand.trad === target.trad) continue;
    if (out.some((o) => o.gloss === cand.gloss)) continue;
    out.push(cand);
  }
  return out;
}

function shuffle<T>(arr: T[], seed: number): T[] {
  let h = (seed * 2654435761) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}
