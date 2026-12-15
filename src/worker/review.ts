// Review: everything FSRS says is due — words, characters, components,
// radicals, zhuyin symbols and grammar points — plus the worst offenders from
// the error bank, as one stored pack of quick exercises. No LLM involved.
import type { Exercise, Pack, PickFace } from "../../shared/schemas";
import type { Env, UEnv } from "./env";
import { cleanGloss, type ItemKind, parseData, randomSeed, sample, shuffle, withAnswer } from "./lib";

type Row = {
  id: number;
  kind: ItemKind;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  data: string | null;
  reps?: number | null;
};

const DUE_LIMIT = 20;
const ERROR_LIMIT = 3;
const PATTERN_ITEMS = 2; // practice items per due grammar point
const COLS = "i.id, i.kind, i.trad, i.pinyin, i.zhuyin, i.gloss, i.data";
const NOT_SKIPPED = "COALESCE(m.source, '') <> 'skipped'";

export async function reviewSummary(env: UEnv): Promise<{ due: number; errors: number }> {
  const due = await env.DB.prepare(
    `SELECT count(*) n FROM mastery m WHERE m.user_id = ? AND m.due_at <= unixepoch() AND ${NOT_SKIPPED}`,
  )
    .bind(env.uid)
    .first<{ n: number }>();
  const errors = await env.DB.prepare("SELECT count(DISTINCT item_id) n FROM error_bank WHERE user_id = ?")
    .bind(env.uid)
    .first<{ n: number }>();
  return { due: due?.n ?? 0, errors: errors?.n ?? 0 };
}

/** A short meaning for an option: the first sense, trimmed. */
function meaning(gloss: string | null): string {
  const g = cleanGloss(gloss ?? "");
  if (g.length <= 40) return g;
  return g.split(/;\s*/)[0]!.slice(0, 40);
}

/** Up to n rows from the pool whose meaning differs from the target's and from each other's. */
function distractors(pool: Row[], target: Row, n: number, seed: number, key: (r: Row) => string): Row[] {
  const taken = new Set([key(target), target.trad]);
  return sample(pool, pool.length, seed).filter((r) => {
    if (r.id === target.id || taken.has(key(r)) || taken.has(r.trad) || !key(r)) return false;
    taken.add(key(r));
    taken.add(r.trad);
    return true;
  }).slice(0, n);
}

const glyph = (c: string): PickFace => ({ glyph: { c, form: "modern", n: 0 } });
const token = (r: Row) => ({ t: r.trad, p: r.pinyin ?? undefined, z: r.zhuyin ?? undefined, g: meaning(r.gloss) });

/** Two directions per kind, alternating: recognise the thing, then produce it. */
function exerciseFor(r: Row, i: number, pool: Row[], seed: number): Exercise[] {
  const forward = i % 2 === 0;
  const s = seed + r.id * 31 + i;
  switch (r.kind) {
    case "word": {
      const ds = distractors(pool, r, 3, s, (x) => meaning(x.gloss));
      if (ds.length < 2) return [];
      if (forward) {
        return [
          {
            id: `rg${r.id}`,
            itemIds: [r.id],
            type: "choice_gloss",
            word: token(r),
            options: shuffle([meaning(r.gloss), ...ds.map((d) => meaning(d.gloss))], s),
            answer: meaning(r.gloss),
          },
        ];
      }
      return [
        {
          id: `rw${r.id}`,
          itemIds: [r.id],
          type: "choice_word",
          gloss: meaning(r.gloss),
          options: shuffle([token(r), ...ds.map((d) => ({ t: d.trad, p: d.pinyin ?? undefined, z: d.zhuyin ?? undefined }))], s),
          answer: r.trad,
        },
      ];
    }
    case "char":
    case "component":
    case "radical": {
      const ds = distractors(pool, r, 3, s, (x) => meaning(x.gloss));
      if (ds.length < 2) return [];
      const what = r.kind === "radical" ? "radical" : r.kind === "component" ? "component" : "character";
      const variants = r.kind === "radical" ? (parseData<{ variants?: string[] }>(r).variants ?? []) : [];
      const explain = `${r.trad}${variants.length ? ` (${variants.join(" ")})` : ""} ${r.pinyin ?? ""} — ${meaning(r.gloss)}`;
      if (forward) {
        const { options, answer } = withAnswer(meaning(r.gloss), ds.map((d) => meaning(d.gloss)), s);
        return [
          {
            id: `rm${r.id}`,
            itemIds: [r.id],
            type: "pick",
            prompt: `What does this ${what} mean?`,
            stem: { ...glyph(r.trad), ...(variants.length ? { sub: `also ${variants.join(" ")}` } : {}) },
            options: options.map((text) => ({ text })),
            answer,
            explain,
            layout: "list",
          },
        ];
      }
      const { options, answer } = withAnswer(r.trad, ds.map((d) => d.trad), s);
      return [
        {
          id: `rc${r.id}`,
          itemIds: [r.id],
          type: "pick",
          prompt: `Which ${what} means “${meaning(r.gloss)}”?`,
          options: options.map(glyph),
          answer,
          explain,
          layout: "grid",
        },
      ];
    }
    case "zhuyin": {
      const ds = distractors(pool, r, 3, s, (x) => x.pinyin ?? "");
      if (ds.length < 2 || !r.pinyin) return [];
      if (forward) {
        const { options, answer } = withAnswer(r.pinyin, ds.map((d) => d.pinyin!), s);
        return [
          {
            id: `rz${r.id}`,
            itemIds: [r.id],
            type: "pick",
            prompt: "Which pinyin is this zhuyin symbol?",
            stem: glyph(r.trad),
            options: options.map((text) => ({ text })),
            answer,
            layout: "grid",
          },
        ];
      }
      const { options, answer } = withAnswer(r.trad, ds.map((d) => d.trad), s);
      return [
        {
          id: `rs${r.id}`,
          itemIds: [r.id],
          type: "pick",
          prompt: `Which zhuyin symbol is pinyin “${r.pinyin}”?`,
          options: options.map(glyph),
          answer,
          layout: "grid",
        },
      ];
    }
    case "pattern": {
      // Grammar points carry their own authored practice (data/grammar → items.data.practice).
      const practice = parseData<{ practice?: Exercise[] }>(r).practice ?? [];
      if (practice.length === 0) return [];
      const start = ((r.reps ?? 0) * PATTERN_ITEMS) % practice.length;
      return Array.from({ length: Math.min(PATTERN_ITEMS, practice.length) }, (_, k) => practice[(start + k) % practice.length]!).map(
        (ex) => ({ ...ex, id: `rp${r.id}-${ex.id}`, itemIds: ex.itemIds.includes(r.id) ? ex.itemIds : [r.id, ...ex.itemIds] }),
      );
    }
  }
}

/** Distractor pools, fetched only for the kinds that are due. */
async function poolsFor(env: Env, kinds: Set<ItemKind>): Promise<Map<ItemKind, Row[]>> {
  const pools = new Map<ItemKind, Row[]>();
  const q = (sql: string) => env.DB.prepare(sql).all<Row>().then((r) => r.results);
  const jobs: Array<Promise<void>> = [];
  const add = (kind: ItemKind, sql: string) => jobs.push(q(sql).then((rows) => void pools.set(kind, rows)));
  if (kinds.has("word")) {
    add(
      "word",
      `SELECT ${COLS} FROM items i WHERE i.kind = 'word' AND i.gloss IS NOT NULL
         AND COALESCE(json_extract(i.data, '$.tbcl'), json_extract(i.data, '$.tocflBand'), 7) <= 3
       ORDER BY RANDOM() LIMIT 150`,
    );
  }
  if (kinds.has("char") || kinds.has("component")) {
    add(
      "char",
      `SELECT ${COLS} FROM items i WHERE i.kind = 'char' AND i.gloss IS NOT NULL
         AND COALESCE(json_extract(i.data, '$.tocflBand'), 7) <= 4
       ORDER BY RANDOM() LIMIT 150`,
    );
  }
  if (kinds.has("radical")) add("radical", `SELECT ${COLS} FROM items i WHERE i.kind = 'radical'`);
  if (kinds.has("zhuyin")) add("zhuyin", `SELECT ${COLS} FROM items i WHERE i.kind = 'zhuyin'`);
  await Promise.all(jobs);
  if (pools.has("char")) pools.set("component", pools.get("char")!);
  return pools;
}

export async function buildReviewPack(env: UEnv): Promise<{ id: number; data: Pack } | null> {
  const due = (
    await env.DB.prepare(
      `SELECT ${COLS}, json_extract(m.state, '$.reps') reps
       FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND m.due_at <= unixepoch() AND ${NOT_SKIPPED}
         AND (i.gloss IS NOT NULL OR i.kind IN ('pattern', 'zhuyin'))
       ORDER BY m.due_at LIMIT ${DUE_LIMIT}`,
    )
      .bind(env.uid)
      .all<Row>()
  ).results;
  const dueIds = due.map((r) => r.id);
  const errors = (
    await env.DB.prepare(
      `SELECT ${COLS}, json_extract(m.state, '$.reps') reps
       FROM error_bank e JOIN items i ON i.id = e.item_id LEFT JOIN mastery m ON m.item_id = i.id AND m.user_id = ?1
       WHERE e.user_id = ?1 AND ${NOT_SKIPPED} AND (i.gloss IS NOT NULL OR i.kind IN ('pattern', 'zhuyin'))
         ${dueIds.length ? `AND i.id NOT IN (${dueIds.join(",")})` : ""}
       GROUP BY i.id ORDER BY max(e.count) DESC, max(e.last_at) DESC LIMIT ${ERROR_LIMIT}`,
    )
      .bind(env.uid)
      .all<Row>()
  ).results;

  const targets = [...due, ...errors];
  if (targets.length === 0) return null;
  const pools = await poolsFor(env, new Set(targets.map((t) => t.kind)));
  const seed = randomSeed();
  const exercises = targets.flatMap((t, i) => exerciseFor(t, i, pools.get(t.kind) ?? [], seed));
  if (exercises.length === 0) return null;

  const pack: Pack = { version: 1, kind: "review", title: `Review · ${targets.length} items`, exercises };
  const res = await env.DB.prepare("INSERT INTO packs (kind, title, status, data) VALUES ('review', ?, 'ready', ?)")
    .bind(pack.title, JSON.stringify(pack))
    .run();
  return { id: res.meta.last_row_id as number, data: pack };
}
