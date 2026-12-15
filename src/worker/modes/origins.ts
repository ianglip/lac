// /api/origins — characters next to their oracle-bone forms.
//
// Two halves:
//  · pure builders (no database): the learning path, the distractor choice and
//    the drill exercises. tests/origins.test.ts runs them over the seed JSON.
//  · routes: the path with progress, a set's drill pack, the mixed drill, and
//    the explorer (one character in full, search).
//
// Every origin text is the seed's `etym.hint` (Dong Chinese) and is marked
// "attested". Nothing here writes a story or draws a form.
import { Hono } from "hono";
import { anyPinyinToZhuyin, plainPinyin } from "../../../shared/pinyin";
import {
  ANCIENT_FORMS,
  type AncientForm,
  type ComponentRole,
  type Exercise,
  type Forms,
  type ItemData,
  type PickFace,
} from "../../../shared/schemas";
import { type AppEnv, type Env, ue, type UEnv } from "../env";
import { cleanGloss, drillPack, getSetting, isHan, parseData, randomSeed, setSetting, type ItemRow } from "../lib";

// ───────────────────────── types ─────────────────────────

export type EtymType = "pictograph" | "ideograph" | "phonosemantic" | "other";
export type StageKey = "pictograph" | "ideograph" | "phonosemantic";
export type Part = { c: string; role: ComponentRole; note?: string };

/** One character (or component / radical) with everything Origins needs. */
export type OriginChar = {
  id: number;
  kind: "char" | "component" | "radical";
  c: string;
  p?: string;
  z?: string;
  /** Short English meaning, fit for an answer button. */
  meaning: string;
  type: EtymType;
  /** The attested origin, one or two sentences. Empty when the source has none. */
  hint: string;
  forms: Forms;
  parts: Part[];
  simp?: string;
  radical?: number;
  strokes?: number;
  /** Commonness: the best frequency rank of a word that uses it (1 = commonest). */
  rank: number;
};

export type OriginSet = { id: string; stage: StageKey; n: number; chars: OriginChar[] };
export type Stage = { key: StageKey; zh: string; title: string; blurb: string; sets: OriginSet[] };

export const STAGES: Array<Omit<Stage, "sets">> = [
  { key: "pictograph", zh: "象形", title: "Pictures", blurb: "A drawing of the thing itself." },
  { key: "ideograph", zh: "會意", title: "Combined pictures", blurb: "Two or more pictures that add up to an idea." },
  { key: "phonosemantic", zh: "形聲", title: "Meaning + sound", blurb: "One part hints at the meaning, another at the sound." },
];

export const SET_SIZE = 6;
const NO_RANK = 1_000_000;
const NO_FORMS: Forms = { oracle: 0, bronze: 0, seal: 0, clerical: 0 };

// ───────────────────────── seeded shuffle ─────────────────────────

/**
 * Deterministic shuffle, in place (same seed → same order). Local on purpose:
 * `shuffle` in lib.ts loses the seed's low bits (`seed * 2654435761` overflows a
 * double), so with four options it can only ever swap positions 0 and 2 — the
 * right answer would sit first two times in three. tests/origins.test.ts
 * checks that every position comes up.
 */
export function shuffle<T>(arr: T[], seed: number): T[] {
  let a = (seed | 0) ^ 0x9e3779b9;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0; // mulberry32
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

// ───────────────────────── meanings ─────────────────────────

// Dictionary glosses that say nothing about what the character means.
const USELESS = /^(used in|abbr\.|(\w+ )?variant of|see |see also|surname|short name for|the .{0,40}dynasty)/i;

/** Strip dictionary apparatus from a gloss: cross-references, asides, classifiers. */
function tidy(gloss: string): string {
  return gloss
    .replace(/^"([^"]+)" radical\b.*$/, "$1") // "person" radical in Chinese characters (Kangxi radical 9)
    .replace(/\([^()]*\)/g, "") // every parenthetical, classifier notes included
    .replace(/CL:[^,;/]+/g, "")
    .replace(/[㐀-鿿]+\|[㐀-鿿]+/g, (m) => m.split("|")[0]!) // 上聲|上声 → 上聲
    .replace(/\[[a-zA-Z0-9 :,·]+\]/g, "") // [shang3 sheng1]
    .replace(/[()]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([;,])/g, "$1")
    .replace(/^[;,\s]+|[;,\s]+$/g, "")
    .trim();
}

/** A short meaning from the glosses on hand, the first usable one winning. */
export function shortMeaning(...glosses: Array<string | null | undefined>): string {
  let fallback = "";
  for (const g of glosses) {
    if (!g) continue;
    const t = tidy(g);
    if (!t) continue;
    if (!fallback) fallback = t;
    if (USELESS.test(t)) continue;
    const senses = t.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    let out = senses[0] ?? t;
    if (senses[1] && out.length + senses[1].length <= 22) out += `, ${senses[1]}`;
    return out.length > 34 ? `${out.slice(0, 32).trimEnd()}…` : out;
  }
  return fallback.length > 34 ? `${fallback.slice(0, 32).trimEnd()}…` : fallback;
}


/** First sentence of an origin text — enough for the line under an answered drill. */
export function firstSentence(hint: string): string {
  const m = hint.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : hint).trim();
}

// ───────────────────────── item rows → OriginChar ─────────────────────────

type Row = Pick<ItemRow, "id" | "kind" | "trad" | "pinyin" | "zhuyin" | "gloss" | "data">;
export type WordRow = { trad: string; pinyin: string | null; zhuyin: string | null; gloss: string | null; rank: number | null };

/** How a character is used in the word list: how common it is and how it is read there. */
export type Usage = {
  rank: number; // best frequency rank of a word that uses it
  readings: Map<string, { weight: number; z?: string }>; // lower-case syllable → how much the word list uses it
  via?: { t: string; g: string }; // the commonest longer word that uses it
  word?: { p: string | null; g: string | null }; // the one-character word itself
};

const TONED = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;

/**
 * Read the word list once per character. A character's own row carries one
 * reading, and for characters with several it is often a rare one (上 shǎng,
 * 會 huǐ, 聽 tìng); the words say how it is actually read: 上午 shàng wǔ.
 */
export function charUsage(words: WordRow[]): Map<string, Usage> {
  const out = new Map<string, Usage>();
  const at = (ch: string): Usage => {
    let u = out.get(ch);
    if (!u) out.set(ch, (u = { rank: NO_RANK, readings: new Map() }));
    return u;
  };
  const viaRank = new Map<string, number>();
  for (const w of words) {
    const chars = [...w.trad];
    const rank = w.rank !== null && Number.isFinite(w.rank) ? w.rank : NO_RANK;
    if (chars.length === 1) {
      const u = at(w.trad);
      u.rank = Math.min(u.rank, rank);
      if (!u.word) u.word = { p: w.pinyin, g: w.gloss };
      continue;
    }
    const syl = (w.pinyin ?? "").split(/\s+/).filter(Boolean);
    const zh = (w.zhuyin ?? "").split(/\s+/).filter(Boolean);
    const weight = 1 / Math.sqrt(Math.min(rank, 20_000));
    chars.forEach((ch, i) => {
      if (!isHan(ch)) return;
      const u = at(ch);
      u.rank = Math.min(u.rank, rank);
      if (w.gloss && rank < (viaRank.get(ch) ?? Infinity)) {
        viaRank.set(ch, rank);
        u.via = { t: w.trad, g: w.gloss };
      }
      if (syl.length !== chars.length) return;
      const p = syl[i]!.toLowerCase();
      if (!TONED.test(p)) return; // neutral tone inside a word says nothing about the character
      const r = u.readings.get(p) ?? { weight: 0, z: zh.length === chars.length ? zh[i] : undefined };
      r.weight += weight;
      u.readings.set(p, r);
    });
  }
  return out;
}

/** The reading to show: the character's own, unless the word list clearly reads it another way. */
export function commonReading(own: string | null, usage: Usage | undefined): { p?: string; z?: string; kept: boolean } {
  const ownKey = (own ?? "").toLowerCase();
  const best = usage ? [...usage.readings.entries()].sort((a, b) => b[1].weight - a[1].weight)[0] : undefined;
  if (!best) return { p: own || undefined, kept: true };
  const ownWeight = usage!.readings.get(ownKey)?.weight ?? 0;
  if (best[0] === ownKey || best[1].weight <= ownWeight * 2) return { p: own || undefined, kept: true };
  return { p: best[0], z: best[1].z, kept: false };
}

/**
 * Read an item row, with what the word list says about the character and, when
 * the character is also a Kangxi radical, the radical's row: the radical table
 * gives the plain reading and meaning (鳥 niǎo "bird") where the dictionary's
 * first entry for a character with several readings is often a rare one.
 */
export function toOriginChar(row: Row, usage?: Usage, radical?: Pick<Row, "pinyin" | "zhuyin" | "gloss">): OriginChar {
  const d = parseData<ItemData>(row);
  const forms = { ...NO_FORMS, ...(d.etym?.forms ?? {}) };
  const asRadical = row.kind === "char" && radical?.pinyin ? radical : undefined;
  const reading = asRadical ? { p: asRadical.pinyin!, z: asRadical.zhuyin ?? undefined, kept: false } : commonReading(row.pinyin, usage);
  const z = reading.kept ? row.zhuyin || undefined : (reading.z ?? (reading.p ? (anyPinyinToZhuyin(reading.p) ?? undefined) : undefined));
  // The meaning: the character's own gloss when its reading stands; when the
  // reading was corrected, the gloss of the one-character word if that word is
  // read the same way. A gloss of a proper noun (capitalised reading) is last.
  const w = usage?.word;
  const wordIsName = !!w?.p && w.p[0] !== w.p[0]!.toLowerCase();
  const wordAgrees = !!w?.p && w.p.toLowerCase() === (reading.p ?? "").toLowerCase();
  const ordered = asRadical
    ? [asRadical.gloss, row.gloss]
    : reading.kept
      ? [row.gloss, wordIsName ? null : w?.g]
      : [wordAgrees && !wordIsName ? w?.g : null, row.gloss, wordIsName ? null : w?.g];
  let meaning = shortMeaning(...ordered);
  if (!meaning || USELESS.test(meaning)) {
    const via = usage?.via ? shortMeaning(usage.via.g) : "";
    meaning = via && !USELESS.test(via) ? `${via} (${usage!.via!.t})` : "";
  }
  return {
    id: row.id,
    kind: row.kind as OriginChar["kind"],
    c: row.trad,
    p: reading.p,
    z,
    meaning,
    type: d.etym?.type ?? "other",
    hint: (d.etym?.hint ?? "").replace(/\s+/g, " ").trim(),
    forms,
    parts: (d.parts ?? []).filter((p) => p.c),
    simp: d.simp && d.simp !== row.trad ? d.simp : undefined,
    radical: d.radical,
    strokes: d.strokes,
    rank: usage?.rank ?? NO_RANK,
  };
}

// ───────────────────────── the path ─────────────────────────

/** Which stage of the path a character belongs to; null = not on the path. */
export function stageOf(ch: OriginChar): StageKey | null {
  if (ch.kind !== "char" || ch.forms.oracle < 1 || !ch.hint || !ch.meaning) return null;
  if (ch.type === "pictograph" || ch.type === "ideograph" || ch.type === "phonosemantic") return ch.type;
  // Unclassified by the source: a sign with no parts (一 上 下) sits with the
  // pictures, anything made of parts with the combined pictures.
  return ch.parts.length === 0 ? "pictograph" : "ideograph";
}

/** Oracle-form characters only: pictures → combined pictures → meaning + sound,
 *  commonest first inside each stage, in sets of about `size`. */
export function buildPath(chars: OriginChar[], size = SET_SIZE): Stage[] {
  return STAGES.map((stage) => {
    const members = chars
      .filter((ch) => stageOf(ch) === stage.key)
      .sort((a, b) => a.rank - b.rank || a.id - b.id);
    const sets: OriginSet[] = [];
    for (let i = 0; i < members.length; i += size) {
      sets.push({ id: `${stage.key}-${sets.length + 1}`, stage: stage.key, n: sets.length + 1, chars: members.slice(i, i + size) });
    }
    // A short tail joins the set before it rather than being a two-card set.
    const last = sets[sets.length - 1];
    const prev = sets[sets.length - 2];
    if (last && prev && last.chars.length < Math.ceil(size / 2)) {
      prev.chars.push(...last.chars);
      sets.pop();
    }
    return { ...stage, sets };
  });
}

export const pathSets = (path: Stage[]): OriginSet[] => path.flatMap((s) => s.sets);
export const findSet = (path: Stage[], id: string): OriginSet | undefined => pathSets(path).find((s) => s.id === id);

// ───────────────────────── distractors ─────────────────────────

/** How easily `b` is mistaken for `a`: shared parts, the same radical, a similar stroke count. */
export function affinity(a: OriginChar, b: OriginChar): number {
  let score = 0;
  const partsA = new Set(a.parts.map((p) => p.c));
  if (b.parts.some((p) => partsA.has(p.c))) score += 4;
  if (partsA.has(b.c) || b.parts.some((p) => p.c === a.c)) score += 3; // one is built from the other
  if (a.radical !== undefined && a.radical === b.radical) score += 3;
  if (a.strokes !== undefined && b.strokes !== undefined) {
    const d = Math.abs(a.strokes - b.strokes);
    score += d <= 1 ? 2 : d <= 3 ? 1 : 0;
  }
  return score;
}

/**
 * `n` wrong answers for `target` out of `pool`: the closest look-alikes, with
 * the characters taught alongside it (`mates`) preferred, so a drill is a real
 * choice between things just seen. Seeded: the same seed gives the same set.
 */
export function distractors(
  target: OriginChar,
  pool: OriginChar[],
  n: number,
  seed: number,
  opts: { mates?: OriginChar[]; ok?: (c: OriginChar) => boolean } = {},
): OriginChar[] {
  const mates = new Set((opts.mates ?? []).map((m) => m.c));
  const seen = new Set<string>([target.c]);
  const cands: Array<{ ch: OriginChar; score: number }> = [];
  for (const ch of [...(opts.mates ?? []), ...pool]) {
    if (seen.has(ch.c)) continue;
    seen.add(ch.c);
    if (ch.meaning === target.meaning) continue; // never two right answers
    if (opts.ok && !opts.ok(ch)) continue;
    cands.push({ ch, score: affinity(target, ch) + (mates.has(ch.c) ? 3 : 0) });
  }
  // Shuffle first so ties break differently per seed, then rank by likeness.
  shuffle(cands, seed);
  cands.sort((a, b) => b.score - a.score);
  // One wrong answer is always a set-mate when there is one; the rest are the
  // nearest look-alikes, drawn from a shortlist so replays differ.
  const mate = cands.find((x) => mates.has(x.ch.c));
  const shortlist = shuffle(cands.slice(0, Math.max(n * 2, n + 2)), seed + 7);
  const out: OriginChar[] = [];
  const meanings = new Set<string>([target.meaning]);
  for (const { ch } of [...(mate ? [mate] : []), ...shortlist, ...cands]) {
    if (out.length >= n) break;
    if (out.includes(ch) || meanings.has(ch.meaning)) continue;
    meanings.add(ch.meaning);
    out.push(ch);
  }
  return out;
}

// ───────────────────────── exercises ─────────────────────────

export type DrillKind = "o2m" | "m2o" | "o2g";
export const DRILL_KINDS: readonly DrillKind[] = ["o2m", "m2o", "o2g"];

const oracleFace = (ch: OriginChar, n = 0): PickFace => ({ glyph: { c: ch.c, form: "oracle", n } });
const modernFace = (ch: OriginChar): PickFace => ({ glyph: { c: ch.c, form: "modern", n: 0 } });

/** Which attested oracle variant to show: the first one, or a seeded one. */
function variantOf(ch: OriginChar, seed: number | null): number {
  return seed === null || ch.forms.oracle < 2 ? 0 : Math.abs(seed) % ch.forms.oracle;
}

/**
 * One drill for `target`:
 *  o2m  oracle form → which modern character
 *  m2o  modern character → which oracle form
 *  o2g  oracle form → what it means
 * `pool` must be characters with an oracle form. Returns null when the pool
 * cannot supply three distinct wrong answers.
 */
export function buildDrill(
  kind: DrillKind,
  target: OriginChar,
  pool: OriginChar[],
  seed: number,
  opts: { idPrefix: string; mates?: OriginChar[]; variants?: boolean } = { idPrefix: "og" },
): Exercise | null {
  if (target.forms.oracle < 1) return null;
  const wrong = distractors(target, pool, 3, seed, { mates: opts.mates, ok: (c) => c.forms.oracle > 0 });
  if (wrong.length < 3) return null;
  const order = shuffle([target, ...wrong], seed + 13);
  const answer = order.indexOf(target);
  const n = variantOf(target, opts.variants ? seed : null);
  const explain = `${target.c} ${target.meaning} — ${firstSentence(target.hint)}`;
  const base = { id: `${opts.idPrefix}:${kind}:${target.c}`, itemIds: [target.id], type: "pick" as const, answer, explain };
  if (kind === "o2m") {
    return {
      ...base,
      prompt: "Which character did this become?",
      stem: { ...oracleFace(target, n), sub: "甲骨文 · oracle bone" },
      options: order.map(modernFace),
      layout: "grid",
    };
  }
  if (kind === "m2o") {
    return {
      ...base,
      prompt: "Which oracle-bone form is it?",
      stem: { token: { t: target.c, p: target.p, z: target.z }, sub: target.meaning },
      say: target.c,
      options: order.map((ch, i) => oracleFace(ch, opts.variants ? variantOf(ch, seed + i) : 0)),
      layout: "grid",
    };
  }
  return {
    ...base,
    prompt: "What does this oracle-bone form mean?",
    stem: { ...oracleFace(target, n), sub: "甲骨文 · oracle bone" },
    options: order.map((ch) => ({ text: ch.meaning })),
    layout: "list",
  };
}

/** The teaching card: evolution strip, what the oldest form depicts, parts, simplified form. */
export function etymCard(ch: OriginChar, lookup: (c: string) => OriginChar | undefined, idPrefix = "og"): Exercise {
  return {
    id: `${idPrefix}:card:${ch.c}`,
    itemIds: [ch.id],
    type: "etym_card",
    char: ch.c,
    meaning: ch.meaning,
    components: ch.parts.map((p) => ({
      c: p.c,
      role: p.role,
      gloss: depicts(p.note) || lookup(p.c)?.meaning || shortNote(p.note),
    })),
    story: ch.hint,
    storyKind: "attested",
    p: ch.p,
    z: ch.z,
    etymType: ch.type,
    forms: ch.forms,
    simp: ch.simp,
  };
}

/** What a part stands for here, when the source says so: "Depicts a hand." → "a hand".
 *  (The dictionary meaning of the part is often something else: 寸 "inch".) */
const depicts = (note: string | undefined): string => {
  const m = /^Depicts (.+?)\.?$/i.exec(firstSentence(note ?? ""));
  return m && m[1]!.length <= 40 ? m[1]! : "";
};

const shortNote = (note: string | undefined): string => {
  const s = firstSentence(note ?? "").replace(/\.$/, "");
  return s.length > 40 ? `${s.slice(0, 38).trimEnd()}…` : s;
};

/**
 * A set's session: cards three at a time, each trio drilled (oracle → modern)
 * as soon as it has been read, then the whole set the other way round
 * (modern → oracle) and by meaning.
 */
export function buildSetExercises(
  set: OriginSet,
  path: Stage[],
  seed: number,
  lookup: (c: string) => OriginChar | undefined = () => undefined,
  skip: ReadonlySet<number> = new Set(),
): Exercise[] {
  const chars = set.chars.filter((ch) => !skip.has(ch.id));
  const stage = path.find((s) => s.key === set.stage);
  const pool = (stage?.sets ?? []).flatMap((s) => s.chars).filter((ch) => !skip.has(ch.id));
  const prefix = `og:${set.id}`;
  const out: Exercise[] = [];
  const drill = (kind: DrillKind, ch: OriginChar, i: number) => {
    const ex = buildDrill(kind, ch, pool, seed + i * 31 + kind.length * kind.charCodeAt(0), { idPrefix: prefix, mates: chars });
    if (ex) out.push(ex);
  };
  for (let i = 0; i < chars.length; i += 3) {
    const trio = chars.slice(i, i + 3);
    for (const ch of trio) out.push(etymCard(ch, lookup, prefix));
    shuffle([...trio], seed + i).forEach((ch, j) => drill("o2m", ch, i + j));
  }
  shuffle([...chars], seed + 101).forEach((ch, i) => drill("m2o", ch, i));
  shuffle([...chars], seed + 202).forEach((ch, i) => drill("o2g", ch, i));
  return out;
}

/** A mixed drill over characters already learned: one question each, kinds
 *  rotating, a different attested variant of the oracle form each time. */
export function buildMixedExercises(targets: OriginChar[], path: Stage[], seed: number): Exercise[] {
  const out: Exercise[] = [];
  const pools = new Map<StageKey, OriginChar[]>(path.map((s) => [s.key, s.sets.flatMap((x) => x.chars)]));
  targets.forEach((ch, i) => {
    const stage = stageOf(ch);
    if (!stage) return;
    const kind = DRILL_KINDS[(i + Math.abs(seed)) % DRILL_KINDS.length]!;
    const ex = buildDrill(kind, ch, pools.get(stage) ?? [], seed + i * 17, { idPrefix: `og:mix:${i}`, variants: true });
    if (ex) out.push(ex);
  });
  return out;
}

// ───────────────────────── the lexicon (cached per isolate) ─────────────────────────

type Lexicon = {
  at: number;
  byChar: Map<string, OriginChar>; // character first, then component, then radical
  path: Stage[];
  radicals: Map<number, OriginChar>; // Kangxi number → the radical
  usedIn: Map<string, string[]>; // part → characters built from it, commonest first
};

let cache: Lexicon | null = null;
const CACHE_MS = 5 * 60_000; // the seed only changes on a re-seed

async function lexicon(env: Env): Promise<Lexicon> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  const [rows, words] = await Promise.all([
    env.DB.prepare(
      "SELECT id, kind, trad, pinyin, zhuyin, gloss, data FROM items WHERE kind IN ('char','component','radical')",
    ).all<Row>(),
    env.DB.prepare(
      "SELECT trad, pinyin, zhuyin, gloss, json_extract(data, '$.rank') rank FROM items WHERE kind = 'word'",
    ).all<WordRow>(),
  ]);
  const usage = charUsage(words.results);

  const byChar = new Map<string, OriginChar>();
  const radicals = new Map<number, OriginChar>();
  const order = { char: 0, component: 1, radical: 2 } as const;
  const radicalRow = new Map(rows.results.filter((r) => r.kind === "radical").map((r) => [r.trad, r]));
  const all = rows.results
    .map((r) => toOriginChar(r, usage.get(r.trad), radicalRow.get(r.trad)))
    .sort((a, b) => order[a.kind] - order[b.kind]);
  const byId = new Map(all.map((ch) => [ch.id, ch]));
  for (const ch of all) if (!byChar.has(ch.c)) byChar.set(ch.c, ch);
  for (const r of rows.results) {
    if (r.kind !== "radical") continue;
    const n = parseData<ItemData>(r).n;
    const ch = byId.get(r.id);
    if (n && ch) radicals.set(n, ch);
  }
  const chars = all.filter((c) => c.kind === "char");
  const usedIn = new Map<string, string[]>();
  for (const ch of [...chars].sort((a, b) => a.rank - b.rank)) {
    for (const p of ch.parts) {
      const list = usedIn.get(p.c) ?? [];
      if (!list.includes(ch.c)) list.push(ch.c);
      usedIn.set(p.c, list);
    }
  }
  cache = { at: Date.now(), byChar, path: buildPath(chars), radicals, usedIn };
  return cache;
}

// ───────────────────────── progress ─────────────────────────

const DONE_KEY = "origins.done"; // item ids of characters whose set has been finished

async function doneIds(env: UEnv): Promise<Set<number>> {
  return new Set((await getSetting<number[]>(env, DONE_KEY)) ?? []);
}

/** Characters he has deleted from his course (the Delete button in a session). */
async function skippedIds(env: UEnv): Promise<Set<number>> {
  const rows = await env.DB.prepare(
    "SELECT m.item_id id FROM mastery m JOIN items i ON i.id = m.item_id WHERE m.user_id = ? AND m.source = 'skipped' AND i.kind = 'char'",
  )
    .bind(env.uid)
    .all<{ id: number }>();
  return new Set(rows.results.map((r) => r.id));
}

// ───────────────────────── routes ─────────────────────────

export const origins = new Hono<AppEnv>();

origins.get("/", (c) => c.json({ mode: "origins", ready: true }));

// The path: stages → sets → characters, with what is done.
origins.get("/path", async (c) => {
  const env = ue(c);
  const [lex, done, skipped] = await Promise.all([lexicon(env), doneIds(env), skippedIds(env)]);
  let total = 0;
  let learned = 0;
  let next: string | null = null;
  const stages = lex.path.map((stage) => ({
    key: stage.key,
    zh: stage.zh,
    title: stage.title,
    blurb: stage.blurb,
    sets: stage.sets.map((set) => {
      const live = set.chars.filter((ch) => !skipped.has(ch.id));
      const got = live.filter((ch) => done.has(ch.id)).length;
      total += live.length;
      learned += got;
      const finished = live.length > 0 && got === live.length;
      if (!finished && live.length > 0 && next === null) next = set.id;
      return {
        id: set.id,
        n: set.n,
        done: finished,
        chars: set.chars.map((ch) => ({
          id: ch.id,
          c: ch.c,
          g: ch.meaning,
          done: done.has(ch.id),
          skipped: skipped.has(ch.id),
        })),
      };
    }),
  }));
  return c.json({ stages, total, learned, next });
});

// A set's session, built fresh each time.
origins.get("/set/:id", async (c) => {
  const env = ue(c);
  const [lex, skipped] = await Promise.all([lexicon(env), skippedIds(env)]);
  const set = findSet(lex.path, c.req.param("id"));
  if (!set) return c.json({ error: "no such set" }, 404);
  const stage = lex.path.find((s) => s.key === set.stage)!;
  const exercises = buildSetExercises(set, lex.path, randomSeed(), (ch) => lex.byChar.get(ch), skipped);
  if (exercises.length === 0) return c.json({ empty: true });
  return c.json({ set: set.id, pack: drillPack(`${stage.zh} ${stage.title} ${set.n}`, exercises) });
});

// The set was played to the end: its characters count as learned here.
origins.post("/done", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { set?: string } | null;
  const env = ue(c);
  const lex = await lexicon(env);
  const set = body?.set ? findSet(lex.path, body.set) : undefined;
  if (!set) return c.json({ error: "no such set" }, 404);
  const done = await doneIds(env);
  for (const ch of set.chars) done.add(ch.id);
  await setSetting(env, DONE_KEY, [...done].sort((a, b) => a - b));
  return c.json({ ok: true, learned: done.size });
});

// Mixed drill over what has been learned: due characters first, then the rest.
origins.get("/drill", async (c) => {
  const env = ue(c);
  const [lex, done, skipped] = await Promise.all([lexicon(env), doneIds(env), skippedIds(env)]);
  const learned = pathSets(lex.path)
    .flatMap((s) => s.chars)
    .filter((ch) => done.has(ch.id) && !skipped.has(ch.id));
  if (learned.length === 0) return c.json({ empty: true });
  const due = await env.DB.prepare(
    "SELECT m.item_id id FROM mastery m JOIN items i ON i.id = m.item_id WHERE m.user_id = ? AND i.kind = 'char' AND m.due_at <= unixepoch()",
  )
    .bind(env.uid)
    .all<{ id: number }>();
  const dueSet = new Set(due.results.map((r) => r.id));
  const seed = randomSeed();
  const ordered = shuffle([...learned], seed).sort((a, b) => Number(dueSet.has(b.id)) - Number(dueSet.has(a.id)));
  const exercises = buildMixedExercises(ordered.slice(0, 12), lex.path, seed);
  if (exercises.length === 0) return c.json({ empty: true });
  return c.json({ pack: drillPack("甲骨文 mixed drill", shuffle(exercises, seed + 5)) });
});

const brief = (ch: OriginChar) => ({
  c: ch.c,
  p: ch.p ?? null,
  z: ch.z ?? null,
  g: ch.meaning,
  forms: ch.forms,
  type: ch.type,
});

// Characters that make a good first look, when the search box is empty.
const STARTERS = "馬魚鳥龜象虎鹿山水火日月雨門車".split("");

// Search by character, pinyin (tones optional) or English.
origins.get("/search", async (c) => {
  const lex = await lexicon(c.env);
  const raw = (c.req.query("q") ?? "").trim();
  if (!raw) {
    return c.json({ results: STARTERS.map((s) => lex.byChar.get(s)).filter((x): x is OriginChar => !!x).map(brief), starters: true });
  }
  const han = [...new Set([...raw].filter(isHan))];
  if (han.length > 0) {
    return c.json({
      results: han.slice(0, 24).map((ch) => {
        const hit = lex.byChar.get(ch);
        return hit ? brief(hit) : { c: ch, p: null, z: null, g: "", forms: NO_FORMS, type: "other" as const };
      }),
    });
  }
  const q = raw.toLowerCase();
  const plainQ = (plainPinyin(q) ?? q).replace(/[^a-zü]/g, "");
  const word = new RegExp(`(^|[^a-z])${q.replace(/[^a-z0-9 ]/g, "")}`, "i");
  const scored: Array<{ ch: OriginChar; score: number }> = [];
  const seen = new Set<string>();
  for (const ch of lex.byChar.values()) {
    if (ch.kind === "radical" || seen.has(ch.c)) continue;
    seen.add(ch.c);
    const plain = ch.p ? (plainPinyin(ch.p) ?? "").toLowerCase() : "";
    let score = 0;
    if (plainQ && plain === plainQ) score = 30;
    else if (ch.meaning.toLowerCase() === q) score = 28;
    else if (q.length >= 2 && word.test(ch.meaning)) score = 20;
    else if (plainQ.length >= 2 && plain.startsWith(plainQ)) score = 10;
    if (score === 0) continue;
    if (ch.forms.oracle > 0) score += 3; // the ones with the best story first
    scored.push({ ch, score });
  }
  scored.sort((a, b) => b.score - a.score || a.ch.rank - b.ch.rank);
  return c.json({ results: scored.slice(0, 40).map((s) => brief(s.ch)) });
});

// One character in full: every attested form, its parts, where it is used.
origins.get("/char/:char", async (c) => {
  const ch = c.req.param("char");
  if ([...ch].length !== 1) return c.json({ error: "one character" }, 400);
  const lex = await lexicon(c.env);
  const hit = lex.byChar.get(ch);
  const [glyphRows, wordRows] = await Promise.all([
    c.env.DB.prepare("SELECT form, n, era, note FROM glyphs WHERE char = ? ORDER BY n").bind(ch).all<{
      form: AncientForm;
      n: number;
      era: string | null;
      note: string | null;
    }>(),
    isHan(ch)
      ? c.env.DB.prepare(
          `SELECT id, trad, pinyin, zhuyin, gloss, json_extract(data, '$.rank') rank, json_extract(data, '$.tbcl') tbcl
           FROM items WHERE kind = 'word' AND trad LIKE ? AND gloss IS NOT NULL
           ORDER BY rank IS NULL, rank, length(trad) LIMIT 12`,
        )
          .bind(`%${ch}%`)
          .all<{ id: number; trad: string; pinyin: string | null; zhuyin: string | null; gloss: string; rank: number | null; tbcl: number | null }>()
      : Promise.resolve({ results: [] }),
  ]);
  // What is on record is what the glyph table lists — trust it over the counts.
  const forms: Forms = { ...NO_FORMS };
  for (const g of glyphRows.results) if (g.form in forms) forms[g.form] = Math.max(forms[g.form], g.n + 1);
  const glyphs = ANCIENT_FORMS.flatMap((f) => glyphRows.results.filter((g) => g.form === f));
  const radical = hit?.radical ? lex.radicals.get(hit.radical) : undefined;
  const set = hit ? pathSets(lex.path).find((s) => s.chars.some((x) => x.id === hit.id)) : undefined;
  return c.json({
    char: ch,
    id: hit?.id ?? null,
    kind: hit?.kind ?? null,
    p: hit?.p ?? null,
    z: hit?.z ?? null,
    meaning: hit?.meaning ?? "",
    simp: hit?.simp ?? null,
    strokes: hit?.strokes ?? null,
    radical: radical ? { n: hit!.radical!, c: radical.c, meaning: radical.meaning } : null,
    type: hit && hit.hint ? hit.type : null,
    hint: hit?.hint ?? "",
    forms,
    oldest: ANCIENT_FORMS.find((f) => forms[f] > 0) ?? null,
    glyphs,
    parts: (hit?.parts ?? []).map((p) => {
      const part = lex.byChar.get(p.c);
      return {
        c: p.c,
        role: p.role,
        note: p.note ?? null,
        g: part?.meaning ?? "",
        p: part?.p ?? null,
        z: part?.z ?? null,
        forms: part?.forms ?? NO_FORMS,
        open: isHan(p.c), // a placeholder like ◎ has no page of its own
      };
    }),
    usedIn: (lex.usedIn.get(ch) ?? []).slice(0, 24),
    words: wordRows.results.map((w) => ({
      id: w.id,
      t: w.trad,
      p: w.pinyin,
      z: w.zhuyin,
      g: shortMeaning(w.gloss) || cleanGloss(w.gloss),
      tbcl: w.tbcl,
    })),
    set: set ? { id: set.id, stage: set.stage, n: set.n } : null,
  });
});
