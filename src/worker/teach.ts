// Teach before test: no word reaches a drill before its sound has been taught.
// Walks a pack and inserts a "meet the sound" card in front of the first
// exercise that uses each word Ian hasn't actually drilled yet.
import type { Exercise, Pack, Token } from "../../shared/schemas";
import { ttsCacheKey } from "../../shared/tts";
import type { Env } from "./index";
import { ttsConfig } from "./tts-cache";

const HAN = /[㐀-鿿]/;
const isHan = (s: string) => HAN.test(s);

/** The R2 key for a word's clip if it's already been synthesized — never
 *  synthesizes here, so building a pack stays fast; the player asks /api/tts
 *  for anything still missing. */
async function cachedClip(
  env: Env,
  text: string,
  pace: "normal" | "slow",
): Promise<string | undefined> {
  const key = await ttsCacheKey(text, ttsConfig(env, pace));
  return (await env.AUDIO.head(key)) ? key : undefined;
}

/** Words an exercise puts in front of the learner, in reading order. */
function wordsOf(ex: Exercise): Token[] {
  const out: Token[] = [];
  const add = (t?: Token) => {
    if (t?.t && isHan(t.t)) out.push(t);
  };
  switch (ex.type) {
    case "translate_to_zh":
    case "translate_to_en":
    case "listen_tiles":
    case "cloze":
    case "speak":
      ex.sentence.tokens.forEach(add);
      break;
    case "match_pairs":
      ex.pairs.forEach((p) => add(p.zh));
      break;
    case "choice_gloss":
      add(ex.word);
      break;
    case "choice_word":
      ex.options.forEach(add);
      break;
    case "write_char":
      add({ t: ex.char, p: ex.p, z: ex.z, g: ex.gloss });
      break;
    case "pattern_card":
      ex.examples.forEach((s) => s.tokens.forEach(add));
      break;
    case "etym_card":
      add({ t: ex.char, g: ex.meaning });
      break;
    case "sound_card":
    case "listen_choice":
      break;
  }
  return out;
}

type Reading = { id?: number; p?: string; z?: string; g?: string; taught: boolean; skipped: boolean };

/** Readings + "has he actually drilled this" for every candidate word. */
async function lookup(env: Env, trads: string[]): Promise<Map<string, Reading>> {
  const out = new Map<string, Reading>();
  if (trads.length === 0) return out;
  const holes = trads.map(() => "?").join(",");
  const rows = await env.DB.prepare(
    `SELECT i.id, i.trad, i.kind, i.pinyin, i.zhuyin, i.gloss, m.state, m.source
       FROM items i LEFT JOIN mastery m ON m.item_id = i.id
      WHERE i.trad IN (${holes}) AND i.kind IN ('word','char')
      ORDER BY CASE i.kind WHEN 'word' THEN 0 ELSE 1 END`,
  )
    .bind(...trads)
    .all<{
      id: number;
      trad: string;
      kind: string;
      pinyin: string | null;
      zhuyin: string | null;
      gloss: string | null;
      state: string | null;
      source: string | null;
    }>();
  for (const r of rows.results) {
    if (out.has(r.trad)) continue; // word rows win over char rows
    let reps = 0;
    if (r.state) {
      try {
        reps = (JSON.parse(r.state) as { reps?: number }).reps ?? 0;
      } catch {
        reps = 0;
      }
    }
    out.set(r.trad, {
      id: r.id,
      p: r.pinyin ?? undefined,
      z: r.zhuyin ?? undefined,
      g: r.gloss ?? undefined,
      taught: reps >= 2, // two graded passes is enough to stop re-teaching it
      skipped: r.source === "skipped",
    });
  }
  return out;
}

/**
 * Insert sound cards ahead of the first exercise that uses each untaught word.
 * `force` cards every word regardless of review history (used when back-filling
 * lessons that were written before sound cards existed).
 */
export async function withSoundCards(
  env: Env,
  pack: Pack,
  opts: { max?: number; force?: boolean } = {},
): Promise<Pack> {
  const max = opts.max ?? 12;
  if (pack.exercises.some((e) => e.type === "sound_card")) return pack;

  const candidates = new Map<string, Token>();
  for (const ex of pack.exercises) {
    for (const tok of wordsOf(ex)) {
      const prev = candidates.get(tok.t);
      // keep the richest version of the token we've seen
      if (!prev || (!prev.p && tok.p) || (!prev.g && tok.g)) candidates.set(tok.t, tok);
    }
  }
  if (candidates.size === 0) return pack;
  const known = await lookup(env, [...candidates.keys()]);

  const carded = new Set<string>();
  const out: Exercise[] = [];
  for (const ex of pack.exercises) {
    for (const tok of wordsOf(ex)) {
      if (carded.size >= max || carded.has(tok.t)) continue;
      const info = known.get(tok.t);
      if (info?.skipped) continue; // a skipped word is never taught again
      if (info?.taught && !opts.force) continue;
      const p = tok.p ?? info?.p;
      if (!p) continue; // never card a word we can't give a reading for
      carded.add(tok.t);
      const chars =
        [...tok.t].length > 1
          ? [...tok.t].filter(isHan).map((c) => {
              const ci = known.get(c);
              // CEDICT capitalizes surname senses (三 "Sān") — wrong inside a word.
              return { t: c, p: ci?.p?.toLowerCase(), z: ci?.z, g: ci?.g };
            })
          : [];
      out.push({
        id: `snd-${tok.t}`,
        // Deliberately unattributed: meeting a sound is exposure, not recall,
        // so it must not count as a review pass in FSRS.
        itemIds: [],
        type: "sound_card",
        word: { t: tok.t, p, z: tok.z ?? info?.z, g: tok.g ?? info?.g },
        chars,
      });
    }
    out.push(ex);
  }
  if (carded.size === 0) return pack;

  // Per-character readings need a second lookup once we know which we used.
  const missing = new Set<string>();
  for (const ex of out) {
    if (ex.type !== "sound_card") continue;
    for (const c of ex.chars) if (!c.p) missing.add(c.t);
  }
  if (missing.size > 0) {
    const chars = await lookup(env, [...missing]);
    for (const ex of out) {
      if (ex.type !== "sound_card") continue;
      ex.chars = ex.chars.map((c) =>
        c.p
          ? c
          : { ...c, p: chars.get(c.t)?.p?.toLowerCase(), z: chars.get(c.t)?.z, g: chars.get(c.t)?.g },
      );
    }
  }

  // Attach clips that already exist in R2; the rest are voiced later (generated
  // packs) or fetched on first play (review, writing, older lessons).
  for (const ex of out) {
    if (ex.type !== "sound_card") continue;
    ex.audio = await cachedClip(env, ex.word.t, "normal");
    ex.audioSlow = await cachedClip(env, ex.word.t, "slow");
  }
  return { ...pack, exercises: out };
}
