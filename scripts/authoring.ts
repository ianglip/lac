// Authoring helpers for hand-written content (grammar points, lessons).
// Authors write Chinese as plain space-separated words; readings, zhuyin,
// glosses and item ids come from the seed lexicon, so authored content can
// never disagree with the app's own data.
//
//   const lex = loadLexicon();
//   sentence(lex, "我 昨天 去 了 台北{Táiběi|Taipei} 。", "I went to Taipei yesterday.")
//
// Token syntax: `詞` looks the word up · `詞{pīnyīn}` overrides the reading
// (polyphones: 行{háng}) · `詞{pīnyīn|gloss}` or `詞{|gloss}` also sets the
// gloss · punctuation stands alone and gets no reading. A word the lexicon
// lacks is read character by character and reported in `lex.unknown` — give it
// a gloss, and have the build step assign it an id as a new lesson word.
import fs from "node:fs";
import path from "node:path";
import { anyPinyinToZhuyin, normalizePinyin } from "../shared/pinyin";
import type { Sentence, Token } from "../shared/schemas";

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
type Row = { trad: string; pinyin: string | null; zhuyin: string | null; gloss: string; data?: Record<string, unknown> };
export type Entry = { id: number; kind: "word" | "char"; trad: string; pinyin: string | null; zhuyin: string | null; gloss: string; level: number };
export type Lexicon = {
  words: Map<string, Entry>;
  chars: Map<string, Entry>;
  /** Tokens that were not in the lexicon as written (filled while tokenizing). */
  unknown: Set<string>;
};

const HAN = /[㐀-鿿]/;
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
const readOr = <T>(n: string, fallback: T): T => (fs.existsSync(path.join(SEED, n)) ? read<T>(n) : fallback);
/** Short display gloss: first sense, without classifier notes or long parentheticals. */
export const shortGloss = (g: string): string =>
  g.replace(/CL:[^,;/]+/g, "").replace(/\([^)]{12,}\)/g, "").split(/[;]/)[0]!.replace(/\s+/g, " ").trim() || g;

export function loadLexicon(): Lexicon {
  const ids = read<Record<string, number>>("ids.lock.json");
  // The same corrected readings and meanings the database gets (scripts/seed-sql.ts).
  const fixes = readOr<Record<string, { pinyin?: string; zhuyin?: string; gloss?: string }>>("fixes.json", {});
  const load = (kind: "word" | "char", files: string[]) => {
    const map = new Map<string, Entry>();
    for (const f of files) {
      for (const r of readOr<Row[]>(f, [])) {
        const id = ids[`${kind}|${r.trad}`];
        if (id === undefined || map.has(r.trad)) continue;
        const level = Number(r.data?.tbcl ?? r.data?.tocflBand ?? 7);
        const f = fixes[`${kind}|${r.trad}`] ?? {};
        map.set(r.trad, {
          id,
          kind,
          trad: r.trad,
          pinyin: f.pinyin ?? (r.pinyin || null),
          zhuyin: f.zhuyin ?? r.zhuyin,
          gloss: f.gloss ?? r.gloss,
          level,
        });
      }
    }
    return map;
  };
  return {
    words: load("word", ["words.json", "extra-words.json", "tbcl-words.json"]),
    chars: load("char", ["chars.json", "extra-chars.json"]),
    unknown: new Set(),
  };
}

/** One token from authoring syntax (see the header). */
export function tok(lex: Lexicon, raw: string): Token {
  const m = /^([^{]+)(?:\{([^|}]*)(?:\|([^}]*))?\})?$/.exec(raw.trim());
  if (!m) throw new Error(`bad token: ${raw}`);
  const [, t, pOverride, gOverride] = m as unknown as [string, string, string | undefined, string | undefined];
  if (!HAN.test(t)) return { t }; // punctuation, digits, latin
  const entry = lex.words.get(t) ?? ([...t].length === 1 ? lex.chars.get(t) : undefined);
  let p: string | undefined;
  let z: string | undefined;
  if (pOverride) {
    p = normalizePinyin(pOverride) ?? pOverride;
    z = anyPinyinToZhuyin(p) ?? undefined;
    if (!z) throw new Error(`cannot read the pinyin override in ${raw}`);
  } else if (entry?.pinyin) {
    p = entry.pinyin;
    z = entry.zhuyin ?? anyPinyinToZhuyin(p) ?? undefined;
  } else {
    // Not a known word: read it character by character.
    const parts = [...t].map((c) => lex.chars.get(c));
    if (parts.some((e) => !e?.pinyin)) throw new Error(`no reading for ${t} — write it as ${t}{pīnyīn|gloss}`);
    p = parts.map((e) => e!.pinyin).join(" ");
    z = parts.map((e) => e!.zhuyin ?? "").join(" ");
  }
  if (!entry) lex.unknown.add(t);
  const g = gOverride || (entry ? shortGloss(entry.gloss) : undefined);
  return { t, ...(p ? { p } : {}), ...(z ? { z } : {}), ...(g ? { g } : {}) };
}

/** A sentence from space-separated authoring tokens plus its English. */
export function sentence(lex: Lexicon, zh: string, en: string): Sentence {
  return { tokens: zh.trim().split(/\s+/).map((w) => tok(lex, w)), en };
}

/** Item ids of the lexicon words (and single characters) used in these tokens. */
export function itemIdsOf(lex: Lexicon, tokens: Token[]): number[] {
  const ids = new Set<number>();
  for (const t of tokens) {
    const e = lex.words.get(t.t) ?? ([...t.t].length === 1 ? lex.chars.get(t.t) : undefined);
    if (e) ids.add(e.id);
  }
  return [...ids];
}

/** Characters used that are above `maxLevel` (TBCL / TOCFL level), for vocabulary-budget checks. */
export function aboveLevel(lex: Lexicon, tokens: Token[], maxLevel: number): string[] {
  return tokens.filter((t) => HAN.test(t.t) && (lex.words.get(t.t)?.level ?? lex.chars.get(t.t)?.level ?? 9) > maxLevel).map((t) => t.t);
}
