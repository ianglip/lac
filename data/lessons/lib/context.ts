// Everything a lesson build looks things up in: the seed lexicon (with TBCL
// levels), the vetted glossary on top of it, character etymology, radicals,
// grammar-point ids and the set of simplified-only characters.
import fs from "node:fs";
import path from "node:path";
import { loadLexicon, tok, type Entry, type Lexicon } from "../../../scripts/authoring";
import { anyPinyinToZhuyin, normalizePinyin, parseSyllable } from "../../../shared/pinyin";
import type { ComponentRole, Forms, Token } from "../../../shared/schemas";
import { GLOSSARY, type GlossaryEntry } from "./glossary";

const SEED = path.join(import.meta.dirname, "..", "..", "seed");
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
const readOr = <T>(n: string, fallback: T): T => (fs.existsSync(path.join(SEED, n)) ? read<T>(n) : fallback);

export const HAN = /[㐀-鿿\u{20000}-\u{2FA1F}]/u;
export const isHan = (s: string): boolean => HAN.test(s);
/** A level no budget reaches: words the lexicon cannot place. */
export const UNLISTED = 9;

export type CharInfo = {
  radical?: number;
  strokes?: number;
  simp?: string;
  etym?: { type?: "pictograph" | "ideograph" | "phonosemantic" | "other"; hint?: string; forms?: Partial<Forms> };
  parts?: Array<{ c: string; role: ComponentRole; note?: string }>;
};
export type Radical = {
  n: number;
  radical: string;
  variants: string[];
  strokes: number;
  meaning: string;
  pinyin: string;
  zhuyin: string | null;
};
export type Vetted = { p?: string; g: string };

export type Ctx = {
  lex: Lexicon;
  glossary: Map<string, Vetted>;
  charInfo: Record<string, CharInfo>;
  radicals: Map<string, Radical>;
  /** Simplified forms that are not also traditional characters (这 说 吗 …). */
  simplifiedOnly: Set<string>;
  /** Every reading the seed lists for a character (polyphone check). */
  readings: Map<string, string[]>;
  /** Item id of `kind|trad` from the id lock, if it has one. */
  itemId: (kind: "word" | "char" | "radical" | "pattern", trad: string) => number | undefined;
  /** The id of a word the lexicon lacks: assigned from 40001 on first use, stable afterwards. */
  lessonWordId: (trad: string) => number;
  /** Words the lexicon lacks that lessons use, by traditional form. */
  lessonWords: Map<string, { trad: string; pinyin: string; zhuyin: string; gloss: string; id: number }>;
};

/** `assign` gives a lesson word its id (scripts/ids.ts IdLock in the real build, a counter in tests). */
export function loadContext(opts: {
  ids: Record<string, number>;
  assign: (trad: string) => number;
  glossary?: Record<string, GlossaryEntry>;
}): Ctx {
  const lex = loadLexicon();
  // The official TBCL level where there is one (word-info.json carries it for the base word list).
  const wordInfo = readOr<Record<string, { tbcl?: number }>>("word-info.json", {});
  const listed = new Set<string>();
  for (const [trad, e] of lex.words) {
    const tbcl = wordInfo[trad]?.tbcl;
    if (tbcl) e.level = tbcl;
    // Band 7 is "beyond the TOCFL list", not a real level: place such words by their characters instead.
    if (tbcl || e.level < 7) listed.add(trad);
  }
  const charLevel = (c: string): number => {
    const w = lex.words.get(c);
    if (w && listed.has(c)) return w.level;
    return lex.chars.get(c)?.level ?? UNLISTED;
  };
  for (const [trad, e] of lex.words) {
    if (!listed.has(trad)) e.level = Math.max(...[...trad].filter(isHan).map(charLevel));
  }

  const charInfo = readOr<Record<string, CharInfo>>("char-info.json", {});
  const simplifiedOnly = new Set<string>();
  for (const [trad, info] of Object.entries(charInfo)) {
    if (info.simp && info.simp !== trad) for (const s of info.simp) simplifiedOnly.add(s);
  }
  for (const c of [...simplifiedOnly]) if (lex.chars.has(c) || charInfo[c]) simplifiedOnly.delete(c);

  const readings = new Map<string, string[]>();
  for (const f of ["chars.json", "extra-chars.json"]) {
    for (const r of readOr<Array<{ trad: string; pinyin: string | null; data?: { readings?: string[] } }>>(f, [])) {
      if (!readings.has(r.trad)) readings.set(r.trad, [...(r.data?.readings ?? []), ...(r.pinyin ? [r.pinyin] : [])]);
    }
  }

  const glossary = new Map<string, Vetted>();
  for (const [trad, v] of Object.entries(opts.glossary ?? GLOSSARY)) {
    glossary.set(trad, typeof v === "string" ? { g: v } : { p: v[0], g: v[1] });
  }

  const ctx: Ctx = {
    lex,
    glossary,
    charInfo,
    radicals: new Map(readOr<Radical[]>("radicals.json", []).map((r) => [r.radical, r])),
    simplifiedOnly,
    readings,
    itemId: (kind, trad) => opts.ids[`${kind}|${trad}`],
    lessonWordId: opts.assign,
    lessonWords: new Map(),
  };
  // Register the glossary's own words (the ones the lexicon lacks) so levels and ids resolve.
  for (const [trad, v] of glossary) {
    if ([...trad].length < 2 || lex.words.has(trad)) continue;
    if (!v.p) continue; // reported when a lesson uses it
    const pinyin = normalizePinyin(v.p) ?? v.p;
    const zhuyin = anyPinyinToZhuyin(pinyin);
    if (!zhuyin) continue;
    const level = Math.max(...[...trad].filter(isHan).map(charLevel));
    // id 0 until a lesson uses it — only used words get an id and a row.
    lex.words.set(trad, { id: 0, kind: "word", trad, pinyin, zhuyin, gloss: v.g, level } satisfies Entry);
  }
  return ctx;
}

/** TBCL-style level of a token: its own if the lexicon lists it, else the hardest of its characters. */
export function levelOf(ctx: Ctx, t: string): number {
  const w = ctx.lex.words.get(t);
  if (w) return w.level;
  const chars = [...t].filter(isHan);
  if (chars.length === 0) return 0;
  return Math.max(...chars.map((c) => ctx.lex.words.get(c)?.level ?? ctx.lex.chars.get(c)?.level ?? UNLISTED));
}

export type Problem = { rule: "gloss" | "reading" | "syntax" | "bank"; message: string };

/** The lexicon word or character behind a token, if any. */
export function entryOf(ctx: Ctx, t: string): Entry | undefined {
  return ctx.lex.words.get(t) ?? ([...t].length === 1 ? ctx.lex.chars.get(t) : undefined);
}

/**
 * One authoring token → display token. Reading and gloss come from, in order:
 * an inline override (`行{háng|row}`), the vetted glossary, the seed lexicon.
 * A seed reading is only trusted where it cannot be the wrong one of several:
 * polyphonic single characters and capitalised (surname-sense) readings must be
 * confirmed in the glossary. Every Han token needs a vetted gloss.
 */
export function resolve(ctx: Ctx, raw: string, problems: Problem[]): Token {
  const m = /^([^{]+)(?:\{([^|}]*)(?:\|([^}]*))?\})?$/.exec(raw.trim());
  if (!m) {
    problems.push({ rule: "syntax", message: `bad token “${raw}”` });
    return { t: raw };
  }
  const t = m[1]!;
  if (!isHan(t)) return { t };
  const inlineP = m[2] || undefined;
  const inlineG = m[3] || undefined;
  const vet = ctx.glossary.get(t);
  let p = inlineP ?? vet?.p;
  const g = inlineG ?? vet?.g;
  if (!g) problems.push({ rule: "gloss", message: `${t} has no vetted gloss — add it to data/lessons/lib/glossary.ts` });
  if (!p) {
    const seed = entryOf(ctx, t)?.pinyin;
    const single = [...t].length === 1;
    if (single && severalReadings(ctx, t)) {
      problems.push({ rule: "reading", message: `${t} has several readings (${(ctx.readings.get(t) ?? []).join(", ")}) — confirm one in the glossary` });
    } else if (seed && seed !== seed.toLowerCase()) {
      problems.push({ rule: "reading", message: `${t} reads “${seed}” in the seed (a proper-noun sense) — confirm the reading in the glossary` });
    } else if (!seed && !single) {
      // A one-off (a number, a phrase): read it character by character, from readings that are not in doubt.
      const parts = [...t].map((c) => ctx.glossary.get(c)?.p ?? (severalReadings(ctx, c) ? undefined : ctx.lex.chars.get(c)?.pinyin?.toLowerCase()));
      if (parts.every(Boolean)) p = parts.join(" ");
      else problems.push({ rule: "reading", message: `${t} is not in the lexicon — give it a reading in the glossary, or inline as ${t}{pīnyīn|gloss}` });
    }
  }
  if (vet?.p) checkSyllables(ctx, t, vet.p, problems);
  try {
    const built = tok(ctx.lex, `${t}{${p ?? ""}|${g ?? ""}}`);
    touch(ctx, t);
    return { t, ...(built.p ? { p: built.p } : {}), ...(built.z ? { z: built.z } : {}), ...(g ? { g } : {}) };
  } catch (e) {
    problems.push({ rule: "reading", message: (e as Error).message });
    return { t, ...(g ? { g } : {}) };
  }
}

const severalReadings = (ctx: Ctx, c: string): boolean =>
  new Set((ctx.readings.get(c) ?? []).map((r) => r.toLowerCase())).size > 1;

/** A glossary reading must be one the seed knows for each character, tone aside (catches typos). */
function checkSyllables(ctx: Ctx, t: string, p: string, problems: Problem[]): void {
  const chars = [...t].filter(isHan);
  const syls = (normalizePinyin(p) ?? p).split(/\s+/);
  if (syls.length !== chars.length) {
    problems.push({ rule: "reading", message: `${t}: the glossary reading “${p}” has ${syls.length} syllables for ${chars.length} characters` });
    return;
  }
  chars.forEach((c, i) => {
    const known = (ctx.readings.get(c) ?? []).map((r) => parseSyllable(r)?.base).filter(Boolean);
    const base = parseSyllable(syls[i]!)?.base;
    if (known.length > 0 && base && !known.includes(base)) {
      problems.push({ rule: "reading", message: `${t}: “${syls[i]}” is not a reading of ${c} the seed knows (${(ctx.readings.get(c) ?? []).join(", ")})` });
    }
  });
}

/** A glossary word the lexicon lacks gets its id and its row the first time a lesson uses it. */
function touch(ctx: Ctx, t: string): void {
  const e = ctx.lex.words.get(t);
  if (!e || e.id !== 0) return;
  e.id = ctx.lessonWordId(t);
  ctx.lessonWords.set(t, { trad: t, pinyin: e.pinyin!, zhuyin: e.zhuyin!, gloss: e.gloss, id: e.id });
}

const TONE_MARKS: Record<string, [string, string]> = { 不: ["bù", "bú"], 一: ["yī", "yí"] };

/**
 * Tone change of 不 and 一 standing as their own token, the way Taiwan's
 * dictionaries and textbooks write it: 不 → bú before a fourth tone; 一 → yí
 * before a fourth tone (and before 個), yì before any other tone. Inside a
 * longer word the glossary carries the reading. Tokens with an inline reading
 * are left alone (一{yī} for ordinals and digits).
 */
export function applySandhi(raws: string[], tokens: Token[]): Token[] {
  return tokens.map((token, i) => {
    const base = TONE_MARKS[token.t];
    if (!base || /\{[^|}]+/.test(raws[i] ?? "")) return token;
    const next = tokens.slice(i + 1).find((n) => isHan(n.t));
    // Nothing follows, or punctuation comes first: citation tone.
    if (!next?.p || tokens.slice(i + 1).findIndex((n) => n === next) !== 0) return withReading(token, base[0]);
    const tone = parseSyllable(next.p.split(/\s+/)[0]!)?.tone ?? 5;
    const fourth = tone === 4 || (token.t === "一" && next.t === "個");
    const p = fourth ? base[1] : token.t === "一" && tone !== 5 ? "yì" : base[0];
    return withReading(token, p);
  });
}

function withReading(token: Token, p: string): Token {
  return { ...token, p, z: anyPinyinToZhuyin(p) ?? token.z };
}

/** Authoring words of a sentence: split on spaces, except inside {reading|gloss}. */
export const splitWords = (zh: string): string[] => zh.match(/(?:[^\s{]|\{[^}]*\})+/g) ?? [];

/** A sentence in authoring syntax → display tokens, with 不/一 tone change applied. */
export function tokenize(ctx: Ctx, zh: string, problems: Problem[]): Token[] {
  const raws = splitWords(zh);
  return applySandhi(raws, raws.map((w) => resolve(ctx, w, problems)));
}

/** Item ids practised by these tokens: the word, else the single character. */
export function idsOf(ctx: Ctx, tokens: Token[]): number[] {
  const ids = new Set<number>();
  for (const t of tokens) {
    const e = isHan(t.t) ? entryOf(ctx, t.t) : undefined;
    if (e && e.id > 0) ids.add(e.id);
  }
  return [...ids];
}
