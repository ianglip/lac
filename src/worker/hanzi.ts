// Hanzi practice: stroke data proxy (R2-cached hanzi-writer-data) and
// auto-built writing packs from typed characters or recently learned words.
import type { Exercise, Pack } from "../../shared/schemas";
import type { Env, UEnv } from "./env";

const HAN = /[㐀-鿿]/;

export async function strokeData(env: Env, ch: string): Promise<Response> {
  const cp = ch.codePointAt(0);
  if (!cp || [...ch].length !== 1 || !HAN.test(ch)) {
    return Response.json({ error: "one Han character required" }, { status: 400 });
  }
  const key = `hanzi/${cp.toString(16)}.json`;
  const cached = await env.AUDIO.get(key);
  if (cached) {
    return new Response(cached.body, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  }
  const res = await fetch(
    `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2/${encodeURIComponent(ch)}.json`,
  );
  if (!res.ok) return Response.json({ error: "no stroke data for this character" }, { status: 404 });
  const body = await res.arrayBuffer();
  await env.AUDIO.put(key, body, { httpMetadata: { contentType: "application/json" } });
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}

type CharRow = { id: number; trad: string; pinyin: string | null; zhuyin: string | null; gloss: string | null };

/** Build a writing-practice pack from explicit characters, or from the
 *  characters of recently learned words when none are given. */
export async function buildHanziPack(
  env: UEnv,
  chars?: string,
): Promise<{ id: number; data: Pack } | null> {
  let targets: string[] = [];
  if (chars && chars.trim()) {
    targets = [...new Set([...chars].filter((c) => HAN.test(c)))].slice(0, 12);
  } else {
    const recent = await env.DB.prepare(
      `SELECT i.trad FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND i.kind='word' AND COALESCE(m.source,'') != 'skipped'
       ORDER BY m.last_review_at DESC LIMIT 12`,
    )
      .bind(env.uid)
      .all<{ trad: string }>();
    const seen = new Set<string>();
    for (const r of recent.results) {
      for (const c of [...r.trad]) {
        if (HAN.test(c)) seen.add(c);
      }
    }
    targets = [...seen].slice(0, 8);
  }
  if (targets.length === 0) return null;

  const placeholders = targets.map(() => "?").join(",");
  const rows = await env.DB.prepare(
    `SELECT id, trad, pinyin, zhuyin, gloss FROM items
     WHERE kind='char' AND trad IN (${placeholders})`,
  )
    .bind(...targets)
    .all<CharRow>();
  const byTrad = new Map(rows.results.map((r) => [r.trad, r]));

  const exercises: Exercise[] = targets.map((ch) => {
    const row = byTrad.get(ch);
    return {
      id: `wc-${ch}`,
      itemIds: row ? [row.id] : [],
      type: "write_char",
      char: ch,
      p: row?.pinyin ?? undefined,
      z: row?.zhuyin ?? undefined,
      gloss: row?.gloss ?? undefined,
    };
  });

  const pack: Pack = {
    version: 1,
    kind: "review",
    title: `寫字 · ${targets.length} characters`,
    exercises,
  };
  const res = await env.DB.prepare(
    "INSERT INTO packs (kind, title, status, data) VALUES ('review', ?, 'ready', ?)",
  )
    .bind(pack.title, JSON.stringify(pack))
    .run();
  return { id: res.meta.last_row_id as number, data: pack };
}
