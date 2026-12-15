// /api/build — Build (how components make characters and characters make
// words) and Bridge (from simplified to traditional). Mounted from
// src/worker/index.ts.
//
// Everything is derived from the seed data by the pure functions in the first
// half of this file: `buildCatalog` turns item rows into sound and meaning
// families, the conversion list, the one-to-many groups and the ordered pools;
// the `…Exercise(s)` builders turn catalog entries into exercises. The routes
// at the bottom load rows from D1 (cached per isolate), read mastery, pick what
// comes next and hand back a drill pack.
import { Hono } from "hono";
import { Pack, type ComponentRole, type Exercise, type PickFace, type Sentence, type Token } from "../../../shared/schemas";
import { type AppEnv, type Env, ue, type UEnv } from "../env";
import { cleanGloss, drillPack, randomSeed, shuffle } from "../lib";
// @ts-ignore JSON module: wrangler and vite bundle it; the repo tsconfig has no resolveJsonModule.
import bridgeJson from "../../../data/seed/bridge.json";

// ---------------------------------------------------------------- inputs

export type Role = ComponentRole;
const isRole = (s: unknown): s is Role => s === "semantic" || s === "phonetic" || s === "iconic" || s === "form";

/** An `items` row of kind char or component. */
export type CharIn = {
  id: number;
  kind: "char" | "component";
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  simp?: string | null;
  strokes?: number | null;
  variantOf?: string | null;
};
/** An `item_components` row. */
export type LinkIn = { char: number; comp: number; role: string | null; position: number };
/** An `items` row of kind word. */
export type WordIn = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  simp?: string | null;
  tbcl?: number | null;
  rank?: number | null;
  senses?: string | string[] | null; // the other senses (JSON array as stored, or parsed)
};
export type RadicalIn = { trad: string; gloss: string | null };
/** A row of data/seed/bridge.json. */
export type BridgeRow = {
  simp: string;
  trad: string;
  kind: "char" | "component";
  uses: number;
  examples: string[];
  simpNote?: string;
  tradNote?: string;
};
export type Source = { chars: CharIn[]; links: LinkIn[]; words: WordIn[]; radicals: RadicalIn[]; bridge: BridgeRow[] };

export const BRIDGE_ROWS = bridgeJson as BridgeRow[];

// ---------------------------------------------------------------- catalog

export type Ch = {
  id: number;
  kind: "char" | "component";
  t: string;
  p?: string;
  z?: string;
  g: string; // short gloss
  clue: string; // the meaning with a little more room, for the build clue
  simp: string; // simplified form (the character itself when they are the same)
  strokes: number;
  rank: number; // rank of the commonest word that uses it (lower = commoner)
  alt?: string; // the character the dictionary calls this a variant of (裏 → 裡)
  plain: string; // toneless pinyin
  root: string; // the radical this is a positional form of (氵 → 水), else itself
  parts: Array<{ c: string; role?: Role }>; // the visible shape split
};
export type Wd = {
  id: number;
  t: string;
  p?: string;
  z?: string;
  g: string;
  clue: string;
  simp: string;
  tbcl: number; // 8 when the word is not on the TBCL list
  rank: number;
  plain: string;
};
export type Family = {
  key: string; // the shared part
  role: "phonetic" | "semantic";
  members: string[]; // characters that carry it in that role, commonest first
  regular: string[]; // sound families: members that still rhyme with the key
  rank: number; // how common the family is (rank of its third member)
};
export type Conv = BridgeRow & {
  id: number; // item id of the traditional form
  g: string;
  examples: string[]; // characters of the app that show it, commonest first (the form itself first when it is one)
};
export type MultiMember = {
  t: string;
  words: Wd[]; // common words written with it, commonest first
  rivals: string[]; // the other members a word can tell it apart from
  variantOf?: string; // a member it is interchangeable with (裏 = 裡)
};
export type MultiGroup = {
  simp: string;
  members: MultiMember[]; // every traditional character behind the simplified one, commonest first
  drillable: boolean; // at least two members have words that tell them apart
  rank: number;
};
export type Catalog = {
  chars: Map<string, Ch>;
  charList: Ch[]; // kind char, commonest first
  words: Wd[]; // by TBCL level, then frequency rank
  wordOf: Map<string, Wd>;
  wordsWith: Map<string, Wd[]>;
  byParts: Map<string, string[]>;
  withPart: Map<string, Ch[]>;
  simpGroups: Map<string, string[]>;
  sound: Family[];
  meaning: Family[];
  compose: string[]; // meaning + sound characters, commonest first
  wordBuild: Wd[];
  conversions: Conv[];
  bridgeWords: Wd[];
  multi: MultiGroup[];
  memo: Map<string, Ch[]>;
};

const NO_RANK = 1_000_000;
export const WORD_BUILD_MAX_LEVEL = 3;
export const WORD_BUILD_MAX_STROKES = 14;

/** One code point a phone font can draw (the rare component shapes live outside the BMP). */
export const drawable = (s: string): boolean => {
  const cps = [...s];
  return cps.length === 1 && cps[0]!.codePointAt(0)! <= 0xffff && s !== "◎";
};

/** Toneless pinyin: "qǐng" → "qing", "nǚ" → "nv". */
export function plain(pinyin: string | null | undefined): string {
  return (pinyin ?? "")
    .normalize("NFD")
    .replace(/ü/g, "v")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .trim();
}

/** The rhyme of one toneless syllable: "qing" → "ing", "yang" → "iang", "ju" → "v". */
export function rhyme(syllable: string): string {
  const s = syllable.split(" ")[0] ?? "";
  if (!s) return "";
  if (s.startsWith("y")) {
    if (s.startsWith("yu")) return `v${s.slice(2)}`;
    if (s.startsWith("yi")) return s.slice(1);
    return `i${s.slice(1)}`.replace(/^iou$/, "iu");
  }
  if (s.startsWith("w")) {
    if (s === "wu") return "u";
    const rest = s.slice(1);
    return rest === "ei" ? "ui" : rest === "en" ? "un" : `u${rest}`;
  }
  const m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])?(.*)$/.exec(s)!;
  const initial = m[1] ?? "";
  const final = m[2] ?? "";
  return /^[jqx]$/.test(initial) && final.startsWith("u") ? `v${final.slice(1)}` : final;
}

/** A gloss short enough for a tile caption: first sense, no dictionary cross-references. */
export function shortGloss(raw: string | null | undefined): string {
  if (!raw) return "";
  const g = cleanGloss(raw)
    .replace(/([㐀-鿿]+)\|[㐀-鿿]+/g, "$1") // CC-CEDICT "trad|simp" pairs: keep the traditional
    .replace(/\[[a-zA-Z0-9:,· ]+\]/g, "")
    .replace(/\((?:bound form|literary|coll\.|dialect|archaic|old|Tw|Taiwan pr\.[^)]*)\)\s*/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const first = (g.split(";")[0] ?? "").trim();
  const short = (first.length > 36 ? (first.split(",")[0] ?? "").trim() : first)
    .replace(/^\([^)]*\)\s*(?=\S)/, "") // "(prefix) can" → "can"
    .replace(/\s*\($/, "")
    .replace(/^\(([^()]*)\)$/, "$1") // a gloss that is one parenthesis: "(adverb of degree)"
    .trim();
  return short || g;
}

/** A gloss that reads as plain English (no cross-reference to another character). */
const plainGloss = (g: string): boolean => g !== "" && !/[㐀-鿿]/.test(g);

/** A gloss that says what the character means in everyday use — not a cross-reference, and for
 *  a single character not the proper-noun sense the dictionary lists first (清 "Qing dynasty"). */
const goodGloss = (g: string, single: boolean): boolean =>
  plainGloss(g) && !/^(?:variant of|old variant of|used in|see |abbr\.|surname |\()/.test(g) && !(single && /^[A-Z][a-z]/.test(g));

function parseSenses(senses: string | string[] | null | undefined): string[] {
  let list: unknown = senses;
  if (typeof senses === "string") {
    try {
      list = JSON.parse(senses);
    } catch {
      list = [];
    }
  }
  return (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string").map(shortGloss);
}

/** The meaning shown as the clue: the gloss plus up to two more senses, kept short. */
export function clueOf(gloss: string, senses: string[], single = false): string {
  const out = gloss ? [gloss] : [];
  for (const g of senses) {
    if (out.length >= 3) break;
    if (goodGloss(g, single) && !/[()]/.test(g) && !out.includes(g) && out.join("; ").length + g.length <= 40) out.push(g);
  }
  return out.join("; ");
}

const push = <K, V>(m: Map<K, V[]>, k: K, v: V): void => {
  const have = m.get(k);
  if (have) have.push(v);
  else m.set(k, [v]);
};
const partsKey = (parts: string[]): string => [...parts].sort().join("|");
const byRank = (a: { rank: number; id: number }, b: { rank: number; id: number }): number => a.rank - b.rank || a.id - b.id;

export function buildCatalog(src: Source): Catalog {
  const radGloss = new Map(src.radicals.map((r) => [r.trad, shortGloss(r.gloss)]));

  // ----- words
  const words: Wd[] = src.words
    .map((w) => {
      const single = [...w.trad].length === 1;
      const senses = parseSenses(w.senses);
      const all = [shortGloss(w.gloss), ...senses].filter(Boolean);
      const g = all.find((x) => goodGloss(x, single)) ?? all[0] ?? "";
      // A single character's reading is not a proper noun's (和 Hé → hé).
      const p = single ? w.pinyin?.toLowerCase() : w.pinyin;
      return {
        id: w.id,
        t: w.trad,
        p: p ?? undefined,
        z: w.zhuyin ?? undefined,
        g,
        clue: clueOf(g, all, single),
        simp: w.simp || w.trad,
        tbcl: w.tbcl ?? 8,
        rank: w.rank ?? NO_RANK,
        plain: plain(w.pinyin),
      };
    })
    .sort((a, b) => a.tbcl - b.tbcl || byRank(a, b));
  const wordOf = new Map<string, Wd>();
  for (const w of words) if (!wordOf.has(w.t)) wordOf.set(w.t, w);
  const wordsWith = new Map<string, Wd[]>();
  const charRank = new Map<string, number>();
  for (const w of [...words].sort(byRank)) {
    for (const c of new Set([...w.t])) {
      if (!charRank.has(c)) charRank.set(c, w.rank);
      push(wordsWith, c, w);
    }
  }

  // ----- characters and components (a character wins over a component of the same shape)
  const chars = new Map<string, Ch>();
  const tradOf = new Map<number, string>();
  const ordered = [...src.chars].sort((a, b) => (a.kind === b.kind ? a.id - b.id : a.kind === "char" ? -1 : 1));
  for (const c of ordered) {
    tradOf.set(c.id, c.trad);
    if (chars.has(c.trad)) continue;
    let g = shortGloss(c.gloss);
    if (c.kind === "component") {
      // A positional form takes its radical's meaning (忄 → heart), not the dictionary's description of the shape.
      const named = /^"([^"]+)" radical/.exec(c.gloss ?? "");
      g = (c.variantOf && radGloss.get(c.variantOf)) || named?.[1] || radGloss.get(c.trad) || g;
    }
    // The single-character word row has the everyday reading (說 shuō; the character row lists
    // readings alphabetically: shuì) and often the better sense (只 "only", not "variant of 隻").
    const w = c.kind === "char" ? wordOf.get(c.trad) : undefined;
    let alt = /variant of ([㐀-鿿])/.exec(c.gloss ?? "")?.[1];
    if (w && goodGloss(w.g, true)) {
      g = w.g;
      alt = undefined;
    } else if (!goodGloss(g, true) && w?.g) g = w.g;
    const p = w?.p || c.pinyin?.toLowerCase() || undefined;
    const z = (w?.p && w.z) || c.zhuyin || undefined;
    chars.set(c.trad, {
      id: c.id,
      kind: c.kind,
      t: c.trad,
      p,
      z,
      g,
      clue: w && w.g === g ? w.clue : g,
      simp: c.simp || c.trad,
      strokes: c.strokes ?? 0,
      rank: charRank.get(c.trad) ?? NO_RANK + c.id,
      ...(alt && alt !== c.trad ? { alt } : {}),
      plain: plain(p),
      root: c.variantOf || c.trad,
      parts: [],
    });
  }
  const linksByChar = new Map<number, LinkIn[]>();
  for (const l of src.links) push(linksByChar, l.char, l);
  for (const [charId, links] of linksByChar) {
    const ch = chars.get(tradOf.get(charId) ?? "");
    if (!ch || ch.id !== charId) continue;
    ch.parts = links
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ c: tradOf.get(l.comp) ?? "", role: isRole(l.role) ? l.role : undefined }))
      .filter((p) => p.c !== "" && chars.has(p.c));
  }

  const charList = [...chars.values()].filter((c) => c.kind === "char").sort(byRank);
  const byParts = new Map<string, string[]>();
  const withPart = new Map<string, Ch[]>();
  const simpGroups = new Map<string, string[]>();
  for (const ch of charList) {
    if (ch.parts.length >= 2) push(byParts, partsKey(ch.parts.map((p) => p.c)), ch.t);
    for (const p of ch.parts) push(withPart, p.c, ch);
    push(simpGroups, ch.simp, ch.t);
  }

  const cat: Catalog = {
    chars,
    charList,
    words,
    wordOf,
    wordsWith,
    byParts,
    withPart,
    simpGroups,
    sound: deriveFamilies(charList, chars, "phonetic"),
    meaning: deriveFamilies(charList, chars, "semantic"),
    compose: charList
      .filter(
        (ch) =>
          drawable(ch.t) &&
          plainGloss(ch.clue) &&
          ch.parts.length >= 2 &&
          ch.parts.length <= 4 &&
          ch.parts.every((p) => drawable(p.c)) &&
          ch.parts.some((p) => p.role === "phonetic") &&
          ch.parts.some((p) => p.role === "semantic"),
      )
      .map((ch) => ch.t),
    wordBuild: words.filter((w) => {
      const cs = [...w.t];
      return (
        cs.length >= 2 &&
        cs.length <= 4 &&
        w.tbcl <= WORD_BUILD_MAX_LEVEL &&
        cs.every((c) => {
          const ch = chars.get(c);
          return !!ch && ch.kind === "char" && ch.strokes > 0 && ch.strokes <= WORD_BUILD_MAX_STROKES;
        })
      );
    }),
    conversions: [],
    bridgeWords: words.filter((w) => w.simp !== w.t && [...w.t].every((c) => chars.has(c))),
    multi: [],
    memo: new Map(),
  };
  cat.conversions = deriveConversions(cat, src.bridge);
  cat.multi = groupOneToMany(cat);
  return cat;
}

export const FAMILY_MIN = { phonetic: 3, semantic: 4 } as const;

/** Characters grouped by a part they share in one role: 青 → 請 清 情 晴 (sound), 氵 → 河 海 洗 (meaning). */
export function deriveFamilies(charList: Ch[], chars: Map<string, Ch>, role: "phonetic" | "semantic"): Family[] {
  const groups = new Map<string, Ch[]>();
  for (const ch of charList) {
    if (!drawable(ch.t)) continue;
    for (const p of ch.parts) if (p.role === role && drawable(p.c)) push(groups, p.c, ch);
  }
  const out: Family[] = [];
  for (const [key, members] of groups) {
    const k = chars.get(key);
    if (!k || members.length < FAMILY_MIN[role]) continue;
    members.sort(byRank);
    const kr = rhyme(k.plain);
    const regular = role === "phonetic" && kr ? members.filter((m) => rhyme(m.plain) === kr).map((m) => m.t) : [];
    // A sound family teaches nothing if the sound has drifted in nearly all of it.
    if (role === "phonetic" && regular.length < 2) continue;
    out.push({ key, role, members: members.map((m) => m.t), regular, rank: members[2]!.rank });
  }
  return out.sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key));
}

/** The usable systematic conversions, the ones that unlock most characters first. */
export function deriveConversions(cat: Catalog, bridge: BridgeRow[]): Conv[] {
  const out: Conv[] = [];
  for (const row of bridge) {
    const item = cat.chars.get(row.trad);
    if (!item || row.uses < 1) continue;
    const examples = row.examples
      .map((e) => cat.chars.get(e))
      .filter((e): e is Ch => !!e && e.kind === "char" && e.simp !== e.t && drawable(e.t) && drawable(e.simp))
      .sort(byRank)
      .map((e) => e.t);
    // 贝 → 貝 is itself a character pair; 讠 → 訁 is only ever a part.
    if (item.kind === "char" && item.simp === row.simp && drawable(row.simp) && drawable(row.trad) && !examples.includes(row.trad)) {
      examples.unshift(row.trad);
    }
    if (examples.length === 0) continue;
    out.push({ ...row, id: item.id, g: plainGloss(item.g) ? item.g : "", examples });
  }
  return out.sort((a, b) => b.uses - a.uses || byRank(cat.chars.get(a.trad)!, cat.chars.get(b.trad)!));
}

/** One simplified form standing for several traditional characters: 发 → 發 / 髮.
 *  Two members that are interchangeable somewhere (the dictionary calls one a variant of the
 *  other, or the lexicon spells a word both ways: 裡面 / 裏面) are never set against each other. */
export function groupOneToMany(cat: Catalog): MultiGroup[] {
  const out: MultiGroup[] = [];
  for (const [simp, trads] of cat.simpGroups) {
    if (trads.length < 2 || !drawable(simp)) continue;
    const all = new Map(
      trads.map((t) => [
        t,
        (cat.wordsWith.get(t) ?? []).filter((w) => [...w.t].length >= 2 && [...w.t].length <= 4 && w.simp.includes(simp)),
      ]),
    );
    const swapped = (w: Wd, a: string, b: string) => cat.wordOf.has(w.t.split(a).join(b));
    const swaps = (a: string, b: string) => all.get(a)!.some((w) => swapped(w, a, b));
    const overlap = (a: string, b: string) =>
      cat.chars.get(a)?.alt === b || cat.chars.get(b)?.alt === a || swaps(a, b) || swaps(b, a);
    // A word tells its character apart only if no other member spells a word in its place (舞台 / 舞臺 does not).
    const telling = new Map(trads.map((t) => [t, all.get(t)!.filter((w) => trads.every((o) => o === t || !swapped(w, t, o)))]));
    const members: MultiMember[] = trads.map((t) => {
      const variantOf = trads.find((o) => o !== t && cat.chars.get(t)?.alt === o);
      return {
        t,
        words: telling.get(t)!.slice(0, 4),
        rivals: trads.filter((o) => o !== t && telling.get(o)!.length > 0 && !overlap(t, o)),
        ...(variantOf ? { variantOf } : {}),
      };
    });
    const live = members.filter((m) => m.words.length > 0 && m.rivals.length > 0);
    // How common the group is = how common its second form is (the first is usually everywhere).
    const second = live.map((m) => m.words[0]!.rank).sort((a, b) => a - b)[1] ?? NO_RANK;
    out.push({ simp, members, drillable: live.length >= 2, rank: second });
  }
  return out.sort((a, b) => Number(b.drillable) - Number(a.drillable) || a.rank - b.rank || a.simp.localeCompare(b.simp));
}

/** The members of a group that get drilled. */
export const liveMembers = (g: MultiGroup): MultiMember[] => g.members.filter((m) => m.words.length > 0 && m.rivals.length > 0);

// ---------------------------------------------------------------- shared pieces

const tokenOfCh = (x: Ch | Wd, withGloss = true): Token => ({
  t: x.t,
  ...(x.p ? { p: x.p } : {}),
  ...(x.z ? { z: x.z } : {}),
  ...(withGloss && x.g ? { g: x.g } : {}),
});
const glyphFace = (c: string): PickFace => ({ glyph: { c, form: "modern", n: 0 } });
const ROLE_WORD: Record<Role, string> = { semantic: "meaning", phonetic: "sound", iconic: "picture", form: "form" };

/** 清 = 氵 (meaning: water) + 青 (sound) */
export function breakdown(cat: Catalog, ch: Ch): string {
  const parts = ch.parts.map((p) => {
    const g = cat.chars.get(p.c)?.g;
    if (!p.role) return p.c;
    return `${p.c} (${ROLE_WORD[p.role]}${p.role !== "phonetic" && g ? `: ${g}` : ""})`;
  });
  return `${ch.t} = ${parts.join(" + ")}`;
}

/** Two shapes of one radical (氵 and 水), which would make either tile right. */
const related = (cat: Catalog, a: string, b: string): boolean =>
  a === b || (cat.chars.get(a)?.root ?? a) === (cat.chars.get(b)?.root ?? b);

/** Same simplified form: variants of one character, or the two sides of a one-to-many case. */
const sameSimp = (cat: Catalog, a: string, b: string): boolean =>
  a === b || (cat.chars.get(a)?.simp ?? a) === (cat.chars.get(b)?.simp ?? b);

/** Characters that look like `t`: they share parts, have a similar stroke count, and are common. */
export function lookalikes(cat: Catalog, t: string): Ch[] {
  const hit = cat.memo.get(t);
  if (hit) return hit;
  const ch = cat.chars.get(t);
  if (!ch) return [];
  const shared = new Map<string, number>();
  const bump = (o: string, by: number) => {
    if (o !== t) shared.set(o, (shared.get(o) ?? 0) + by);
  };
  for (const p of ch.parts) {
    // Sharing a rare part (門 in 們 問) says more than sharing a part half the lexicon has (口).
    const by = 60 + 400 / Math.sqrt((cat.withPart.get(p.c)?.length ?? 0) + 1);
    for (const o of cat.withPart.get(p.c) ?? []) bump(o.t, by + (p === ch.parts[0] && o.parts[0]?.c === p.c ? 80 : 0)); // same side
    bump(p.c, 150); // 買 looks like 貝
  }
  for (const o of cat.withPart.get(t) ?? []) bump(o.t, 150); // 貝 looks like 買
  const scored: Array<{ c: Ch; v: number }> = [];
  for (const [o, n] of shared) {
    const c = cat.chars.get(o);
    if (!c || c.kind !== "char" || !drawable(o)) continue;
    scored.push({ c, v: n - Math.abs(c.strokes - ch.strokes) * 12 - Math.min(40, c.rank / 250) });
  }
  scored.sort((a, b) => b.v - a.v || a.c.id - b.c.id);
  const out = scored.slice(0, 24).map((s) => s.c);
  if (out.length < 12) {
    const have = new Set(out.map((c) => c.t));
    for (const c of cat.charList) {
      if (out.length >= 12) break;
      if (c.t !== t && !have.has(c.t) && drawable(c.t) && Math.abs(c.strokes - ch.strokes) <= 2) out.push(c);
    }
  }
  cat.memo.set(t, out);
  return out;
}

/** A part worth offering as a wrong tile: drawable, more than a single stroke, and seen in real characters. */
const decentPart = (cat: Catalog, c: string): boolean => {
  const ch = cat.chars.get(c);
  if (!ch || !drawable(c) || ch.strokes === 1) return false;
  return (ch.kind === "char" && ch.rank < NO_RANK) || (cat.withPart.get(c)?.length ?? 0) >= 4;
};

/** Up to n of the closest candidates that pass `ok`, varied by seed. */
function choose<T>(pool: T[], n: number, seed: number, ok: (x: T) => boolean, window = n + 3): T[] {
  const good: T[] = [];
  for (const x of pool) {
    if (good.length >= window) break;
    if (ok(x) && !good.includes(x)) good.push(x);
  }
  return shuffle(good, seed).slice(0, n);
}

function pickExercise(
  id: string,
  itemIds: number[],
  prompt: string,
  stem: PickFace | undefined,
  answer: PickFace,
  distractors: PickFace[],
  seed: number,
  extra: { explain?: string; say?: string; layout?: "list" | "grid" } = {},
): Exercise {
  const options = shuffle([answer, ...distractors], seed);
  return {
    id,
    type: "pick",
    itemIds,
    prompt,
    ...(stem ? { stem } : {}),
    options,
    answer: options.indexOf(answer),
    layout: extra.layout ?? "grid",
    ...(extra.explain ? { explain: extra.explain } : {}),
    ...(extra.say ? { say: extra.say } : {}),
  };
}

function* combos<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) {
    yield acc;
    return;
  }
  for (let i = start; i < arr.length; i++) yield* combos(arr, k, i + 1, [...acc, arr[i]!]);
}

/** Characters other than `target` that tiles of `bank` can form and that the clue
 *  (meaning + reading) would also fit: same sound, same gloss, or a variant. */
export function rivalChars(cat: Catalog, target: Ch, bank: string[]): string[] {
  const out = new Set<string>();
  for (let k = 2; k <= Math.min(4, bank.length); k++) {
    for (const combo of combos(bank, k)) {
      for (const x of cat.byParts.get(partsKey(combo)) ?? []) {
        if (x === target.t) continue;
        const o = cat.chars.get(x)!;
        if ((o.plain && o.plain === target.plain) || o.g === target.g || sameSimp(cat, x, target.t)) out.add(x);
      }
    }
  }
  return [...out];
}

/** Words other than `target` that tiles of `bank` can spell and that the clue would also
 *  fit: same reading, or (when the clue is the simplified word) the same simplified form. */
export function rivalWords(cat: Catalog, target: Wd, bank: string[], bySimp: boolean): string[] {
  const n = [...target.t].length;
  const out = new Set<string>();
  const used = bank.map(() => false);
  const walk = (acc: string, depth: number): void => {
    if (depth === n) {
      const w = cat.wordOf.get(acc);
      if (w && w.t !== target.t && ((w.plain && w.plain === target.plain) || (bySimp && w.simp === target.simp))) {
        out.add(w.t);
      }
      return;
    }
    for (let i = 0; i < bank.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      walk(acc + bank[i]!, depth + 1);
      used[i] = false;
    }
  };
  walk("", 0);
  return [...out];
}

// ---------------------------------------------------------------- Build: characters

/** Assemble a character from its parts. Distractor tiles never complete a rival character. */
export function charExercise(cat: Catalog, t: string, seed: number): Exercise | null {
  const ch = cat.chars.get(t);
  if (!ch || ch.parts.length < 2 || ch.parts.length > 4 || !ch.parts.every((p) => drawable(p.c))) return null;
  if (!plainGloss(ch.clue)) return null; // a clue that names the character gives it away
  const right = ch.parts.map((p) => p.c);
  // Best confusers first: the other parts of look-alike characters (嗎 → 口, 姐 → 且), then common parts.
  const near = lookalikes(cat, t)
    .slice(0, 10)
    .flatMap((o) => o.parts.map((p) => p.c));
  const common = [...cat.meaning.slice(0, 20), ...cat.sound.slice(0, 40)].map((f) => f.key);
  const pool = [...shuffle([...new Set(near)], seed), ...shuffle(common, seed + 1)];
  const bank = [...right];
  const want = right.length + (right.length >= 3 ? 3 : 4);
  for (const cand of pool) {
    if (bank.length >= want) break;
    if (!decentPart(cat, cand) || cand === t || bank.some((b) => related(cat, b, cand))) continue;
    if (rivalChars(cat, ch, [...bank, cand]).length > 0) continue;
    bank.push(cand);
  }
  if (bank.length < right.length + 2) return null;
  return {
    id: `build:c:${t}`,
    type: "build_char",
    itemIds: [ch.id],
    level: "char",
    target: tokenOfCh(ch),
    clue: ch.clue || t,
    parts: ch.parts.map((p) => {
      const g = cat.chars.get(p.c)?.g;
      return { c: p.c, ...(p.role ? { role: p.role } : {}), ...(g ? { gloss: g } : {}) };
    }),
    bank: shuffle(bank, seed + 2),
  };
}

/** Which of these is said like 青? — one family member among characters that neither carry 青 nor rhyme with it. */
export function saidLikePick(cat: Catalog, fam: Family, member: string, seed: number): Exercise | null {
  const key = cat.chars.get(fam.key);
  const m = cat.chars.get(member);
  if (!key || !m || !fam.regular.includes(member)) return null;
  const kr = rhyme(key.plain);
  const inFamily = new Set(fam.members);
  const ok = (o: Ch) =>
    o.t !== key.t &&
    !inFamily.has(o.t) &&
    !!o.plain &&
    rhyme(o.plain) !== kr &&
    o.parts.every((p) => p.c !== fam.key) &&
    o.rank < NO_RANK;
  const wrong = choose(lookalikes(cat, member), 3, seed, ok, 8);
  if (wrong.length < 3) {
    for (const o of choose(cat.charList.slice(0, 600), 3 - wrong.length, seed, (o) => ok(o) && !wrong.includes(o) && drawable(o.t), 40)) {
      wrong.push(o);
    }
  }
  if (wrong.length < 2) return null;
  return pickExercise(
    `fam:${fam.key}:said:${member}`,
    [m.id],
    `Which one is said like ${key.t}?`,
    { token: tokenOfCh(key, false), ...(key.g ? { sub: key.g } : {}) },
    glyphFace(m.t),
    wrong.map((o) => glyphFace(o.t)),
    seed,
    { explain: breakdown(cat, m), say: key.t },
  );
}

/** Which part gives 清 its sound (or its meaning)? — its own parts plus parts it does not have. */
export function whichPartPick(cat: Catalog, member: string, role: "phonetic" | "semantic", seed: number): Exercise | null {
  const m = cat.chars.get(member);
  if (!m || !m.parts.every((p) => drawable(p.c))) return null;
  const keyed = m.parts.filter((p) => p.role === role);
  if (keyed.length !== 1 || m.parts.length < 2 || m.parts.length > 3) return null;
  const own = m.parts.map((p) => p.c);
  const pool = [
    ...shuffle([...new Set(lookalikes(cat, member).slice(0, 8).flatMap((o) => o.parts.map((p) => p.c)))], seed),
    ...shuffle((role === "phonetic" ? cat.sound : cat.meaning).slice(0, 30).map((f) => f.key), seed + 1),
  ];
  const extra: string[] = [];
  for (const cand of pool) {
    if (own.length + extra.length >= 4) break;
    if (!decentPart(cat, cand) || cand === member || [...own, ...extra].some((b) => related(cat, b, cand))) continue;
    extra.push(cand);
  }
  return pickExercise(
    `fam:${role}:part:${member}`,
    [m.id],
    role === "phonetic" ? `Which part gives ${m.t} its sound?` : `Which part gives ${m.t} its meaning?`,
    { token: tokenOfCh(m, false), ...(m.g ? { sub: m.g } : {}) },
    glyphFace(keyed[0]!.c),
    [...own.filter((c) => c !== keyed[0]!.c), ...extra].map(glyphFace),
    seed,
    { explain: breakdown(cat, m) },
  );
}

/** Which character means "river"? — the member among characters with other meaning parts. */
export function meaningPick(cat: Catalog, fam: Family, member: string, seed: number): Exercise | null {
  const m = cat.chars.get(member);
  if (!m || !plainGloss(m.g)) return null;
  const ok = (o: Ch) => o.t !== m.t && o.g !== "" && o.g !== m.g && o.parts.every((p) => !related(cat, p.c, fam.key));
  // Same sound part, different meaning part (河 何 哥) is the sharpest test of the meaning part.
  const siblings = m.parts.filter((p) => p.c !== fam.key).flatMap((p) => cat.withPart.get(p.c) ?? []);
  const wrong = choose([...siblings, ...lookalikes(cat, member)], 3, seed, (o) => ok(o) && drawable(o.t), 6);
  if (wrong.length < 2) return null;
  return pickExercise(
    `fam:${fam.key}:means:${member}`,
    [m.id],
    `Which character means “${m.g}”?`,
    undefined,
    glyphFace(m.t),
    wrong.map((o) => glyphFace(o.t)),
    seed,
    { explain: breakdown(cat, m) },
  );
}

/** A family drill: each of its commonest members once, cycling through the three drills, then a second lap. */
export function familyExercises(cat: Catalog, fam: Family, seed: number): Exercise[] {
  const members = fam.members.slice(0, 8);
  const makers: Array<(m: string, s: number) => Exercise | null> =
    fam.role === "phonetic"
      ? [(m, s) => saidLikePick(cat, fam, m, s), (m, s) => whichPartPick(cat, m, "phonetic", s), (m, s) => charExercise(cat, m, s)]
      : [(m, s) => whichPartPick(cat, m, "semantic", s), (m, s) => meaningPick(cat, fam, m, s), (m, s) => charExercise(cat, m, s)];
  const out: Exercise[] = [];
  const ids = new Set<string>();
  const add = (m: string, i: number, lap: number) => {
    for (let k = 0; k < makers.length; k++) {
      const ex = makers[(i + lap + k) % makers.length]!(m, seed + i * 7 + lap * 31);
      if (ex && !ids.has(ex.id)) {
        ids.add(ex.id);
        out.push(ex);
        return;
      }
    }
  };
  members.forEach((m, i) => add(m, i, 0));
  members.slice(0, 4).forEach((m, i) => add(m, i, 1));
  return out;
}

// ---------------------------------------------------------------- Build and Bridge: words

/** Assemble a word from character tiles. `bridge`: the clue is the simplified word and the
 *  distractors are look-alikes of the characters that change. */
export function wordExercise(cat: Catalog, w: Wd, seed: number, bridge = false): Exercise | null {
  const cs = [...w.t];
  if (cs.length < 2 || cs.length > 4 || !cs.every((c) => drawable(c) && cat.chars.has(c))) return null;
  const simp = [...w.simp];
  const differs = bridge && simp.length === cs.length ? cs.filter((c, i) => simp[i] !== c) : [];
  const changed = differs.length > 0 ? differs : cs;
  let pool: string[];
  if (bridge) {
    pool = shuffle([...new Set(changed.flatMap((c) => lookalikes(cat, c).slice(0, 5).map((o) => o.t)))], seed);
  } else {
    // Characters the target's characters make other common words with (電話 → 話), then look-alikes.
    const partners = cs.flatMap((c) =>
      (cat.wordsWith.get(c) ?? [])
        .filter((o) => o.tbcl <= WORD_BUILD_MAX_LEVEL + 1 && [...o.t].length <= 3)
        .slice(0, 6)
        .flatMap((o) => [...o.t]),
    );
    pool = [
      ...shuffle([...new Set(partners)], seed),
      ...shuffle(cs.flatMap((c) => lookalikes(cat, c).slice(0, 3).map((o) => o.t)), seed + 1),
    ];
  }
  const bank = [...cs];
  const want = cs.length + (cs.length >= 3 ? 3 : 4);
  for (const cand of pool) {
    if (bank.length >= want) break;
    if (!drawable(cand) || bank.includes(cand) || cs.some((c) => sameSimp(cat, c, cand))) continue;
    if (simp.includes(cand)) continue; // the simplified form is never a wrong tile
    if (rivalWords(cat, w, [...bank, cand], bridge).length > 0) continue;
    bank.push(cand);
  }
  if (bank.length < cs.length + 1 || bank.length < 3) return null;
  return {
    id: `${bridge ? "bridge" : "build"}:w:${w.t}`,
    type: "build_char",
    itemIds: [w.id],
    level: "word",
    target: tokenOfCh(w),
    clue: bridge ? `${w.simp} — ${w.g}` : w.clue || w.t,
    parts: cs.map((c) => {
      const g = cat.chars.get(c)?.g;
      return { c, ...(g ? { gloss: g } : {}) };
    }),
    bank: shuffle(bank, seed + 2),
  };
}

/** See the simplified word, pick its traditional spelling among spellings with a look-alike character. */
export function bridgeWordPick(cat: Catalog, w: Wd, seed: number): Exercise | null {
  const cs = [...w.t];
  const simp = [...w.simp];
  if (simp.length !== cs.length || !cs.every((c) => drawable(c))) return null;
  const changed = cs.map((c, i) => (simp[i] !== c ? i : -1)).filter((i) => i >= 0);
  if (changed.length === 0) return null;
  const wrong: string[] = [];
  for (let round = 0; round < 6 && wrong.length < 3; round++) {
    const i = changed[round % changed.length]!;
    const swap = choose(
      lookalikes(cat, cs[i]!),
      1,
      seed + round,
      (o) => {
        const spelled = cs.map((c, j) => (j === i ? o.t : c)).join("");
        return (
          o.simp !== simp[i] && // not the other side of a one-to-many case
          o.t !== simp[i] &&
          !cat.wordOf.has(spelled) &&
          !wrong.includes(spelled)
        );
      },
      3,
    )[0];
    if (swap) wrong.push(cs.map((c, j) => (j === i ? swap.t : c)).join(""));
  }
  if (wrong.length < 2) return null;
  const face = (t: string): PickFace => ({ token: { t }, hideReading: true });
  return pickExercise(
    `bridge:pick:${w.t}`,
    [w.id],
    "Traditional spelling?",
    { token: { t: w.simp, ...(w.p ? { p: w.p } : {}), ...(w.z ? { z: w.z } : {}) }, ...(w.g ? { sub: w.g } : {}) },
    face(w.t),
    wrong.map(face),
    seed,
    { explain: changed.map((i) => `${simp[i]} → ${cs[i]}`).join(" · "), layout: "list" },
  );
}

export function bridgeWordExercises(cat: Catalog, list: Wd[], seed: number): Exercise[] {
  const out: Exercise[] = [];
  list.forEach((w, i) => {
    const s = seed + i * 13;
    const ex = i % 2 === 0 ? (bridgeWordPick(cat, w, s) ?? wordExercise(cat, w, s, true)) : (wordExercise(cat, w, s, true) ?? bridgeWordPick(cat, w, s));
    if (ex) out.push(ex);
  });
  return out;
}

// ---------------------------------------------------------------- Bridge: conversions

const SIDE: Record<string, string> = { 左: "left side", 右: "right side", 上: "top", 下: "bottom" };
/** "杨右旁" → the right side of 杨 */
export function noteText(note: string): string {
  const m = /^(.)([左右上下])旁$/u.exec(note);
  return m ? `the ${SIDE[m[2]!]} of ${m[1]}` : note;
}
export const convLabel = (c: Pick<BridgeRow, "simp" | "trad" | "simpNote" | "tradNote">): { simp: string; trad: string } => ({
  simp: c.simpNote ? noteText(c.simpNote) : c.simp,
  trad: c.tradNote ? noteText(c.tradNote) : c.trad,
});

function exampleSentence(cat: Catalog, t: string): Sentence {
  const ch = cat.chars.get(t)!;
  return { tokens: [tokenOfCh(ch)], en: `${ch.simp} → ${ch.t}${ch.g ? ` · ${ch.g}` : ""}` };
}

/** Look-alikes of `t`, those that carry the part `via` first (for 買 under 贝 → 貝: 賣 貴 員). */
function lookalikesVia(cat: Catalog, t: string, via: string | undefined): Ch[] {
  const pool = lookalikes(cat, t).filter((o) => !related(cat, o.t, t));
  if (!via) return pool;
  const carries = (o: Ch) => related(cat, o.t, via) || o.parts.some((p) => related(cat, p.c, via));
  return [...pool.filter(carries), ...pool.filter((o) => !carries(o))];
}

/** Simplified stem → the traditional character among look-alikes (none of which shares the stem's simplified form). */
export function toTradPick(cat: Catalog, t: string, conv: Conv | null, seed: number): Exercise | null {
  const ch = cat.chars.get(t);
  if (!ch || ch.simp === ch.t || !drawable(ch.simp) || !drawable(t)) return null;
  const wrong = choose(lookalikesVia(cat, t, conv?.trad), 3, seed, (o) => o.simp !== ch.simp && o.t !== ch.simp, 5);
  if (wrong.length < 2) return null;
  return pickExercise(
    `bridge:s2t:${t}`,
    conv && conv.id !== ch.id ? [ch.id, conv.id] : [ch.id],
    "Traditional form?",
    { token: { t: ch.simp, ...(ch.p ? { p: ch.p } : {}), ...(ch.z ? { z: ch.z } : {}) }, ...(ch.g ? { sub: ch.g } : {}) },
    glyphFace(t),
    wrong.map((o) => glyphFace(o.t)),
    seed,
    { explain: `${ch.simp} → ${ch.t}` },
  );
}

/** Traditional stem → its simplified form among the simplified forms of look-alikes. */
export function toSimpPick(cat: Catalog, t: string, conv: Conv | null, seed: number): Exercise | null {
  const ch = cat.chars.get(t);
  if (!ch || ch.simp === ch.t || !drawable(ch.simp) || !drawable(t)) return null;
  const taken = new Set<string>([ch.simp, ch.t]);
  const wrong: Ch[] = [];
  // Look-alikes that are themselves simplified first, so every option is a form he knows.
  const pool = lookalikesVia(cat, t, conv?.trad);
  for (const o of [...pool.filter((x) => x.simp !== x.t), ...pool]) {
    if (wrong.length >= 5) break;
    if (!drawable(o.simp) || taken.has(o.simp)) continue;
    taken.add(o.simp);
    wrong.push(o);
  }
  const chosen = shuffle(wrong, seed).slice(0, 3);
  if (chosen.length < 2) return null;
  return pickExercise(
    `bridge:t2s:${t}`,
    conv && conv.id !== ch.id ? [ch.id, conv.id] : [ch.id],
    "Which simplified form is this?",
    { token: tokenOfCh(ch, false), ...(ch.g ? { sub: ch.g } : {}) },
    glyphFace(ch.simp),
    chosen.map((o) => glyphFace(o.simp)),
    seed,
    { explain: `${ch.t} ← ${ch.simp}` },
  );
}

/** One conversion: its card with example pairs, then picks both ways on its examples. */
export function conversionExercises(cat: Catalog, conv: Conv, seed: number): Exercise[] {
  const label = convLabel(conv);
  const gloss = conv.g ? ` (${conv.g})` : "";
  const more = conv.uses > 1 ? ` It turns up in ${conv.uses} of your characters.` : "";
  const explanation =
    conv.kind === "component" || conv.simpNote || conv.tradNote
      ? `Traditional writes ${label.trad} where simplified has ${label.simp}${gloss}.${more}`
      : `Simplified ${label.simp} is traditional ${label.trad}${gloss}.${more}`;
  const out: Exercise[] = [
    {
      id: `bridge:card:${conv.simp}`,
      type: "pattern_card",
      itemIds: [conv.id],
      title: `${label.simp} → ${label.trad}`,
      explanation,
      examples: conv.examples.slice(0, 4).map((e) => exampleSentence(cat, e)),
    },
  ];
  const self = conv.examples[0] === conv.trad;
  const picks: Exercise[] = [];
  const add = (ex: Exercise | null) => {
    if (ex && !picks.some((o) => o.id === ex.id)) picks.push(ex);
  };
  if (self) {
    add(toTradPick(cat, conv.trad, conv, seed)); // 贝 → 貝 is a character pair itself
  } else if (drawable(conv.simp) && drawable(conv.trad) && !conv.simpNote && !conv.tradNote) {
    // The part on its own, among the traditional forms of other parts.
    const others = choose(
      cat.conversions,
      3,
      seed,
      (o) => o.simp !== conv.simp && o.kind === conv.kind && drawable(o.trad) && drawable(o.simp) && !o.tradNote && !o.simpNote,
      8,
    );
    if (others.length >= 2) {
      add(
        pickExercise(
          `bridge:part:${conv.simp}`,
          [conv.id],
          "Traditional form of this part?",
          { glyph: { c: conv.simp, form: "modern", n: 0 }, ...(conv.g ? { sub: conv.g } : {}) },
          glyphFace(conv.trad),
          others.map((o) => glyphFace(o.trad)),
          seed,
          { explain: `${conv.simp} → ${conv.trad}` },
        ),
      );
    }
  }
  // Then its examples, alternating direction; a repeat starts from a different example.
  const rest = conv.examples.filter((e) => e !== conv.trad).slice(0, 6);
  const start = rest.length > 2 ? Math.abs(seed) % rest.length : 0;
  const makers = [toTradPick, toSimpPick];
  for (let i = 0; i < rest.length && picks.length < 3; i++) {
    add(makers[picks.length % 2]!(cat, rest[(start + i) % rest.length]!, conv, seed + i));
  }
  if (self && picks.length < 2) add(toSimpPick(cat, conv.trad, conv, seed + 1));
  return [...out, ...picks];
}

// ---------------------------------------------------------------- Bridge: one simplified, several traditional

/** A group's card (one disambiguating word per form), then picks: the simplified word, choose its traditional spelling. */
export function multiExercises(cat: Catalog, group: MultiGroup, seed: number): Exercise[] {
  const live = liveMembers(group);
  if (live.length < 2) return [];
  const forms = live.map((m) => m.t);
  const face = (t: string): PickFace => ({ token: { t }, hideReading: true });
  const out: Exercise[] = [
    {
      id: `multi:card:${group.simp}`,
      type: "pattern_card",
      itemIds: forms.map((t) => cat.chars.get(t)!.id),
      title: `${group.simp} → ${forms.join(" · ")}`,
      explanation: `One simplified form, ${forms.length === 2 ? "two" : forms.length} traditional characters. The word tells you which.`,
      examples: live.slice(0, 4).map((m) => {
        const w = m.words[0]!;
        return { tokens: [tokenOfCh(w)], en: `${w.simp} → ${w.t}${plainGloss(w.g) ? ` · ${w.g}` : ""}` };
      }),
    },
  ];
  const explain = live.map((m) => `${m.t}: ${m.words.slice(0, 2).map((w) => w.t).join(" ")}`).join(" · ");
  const picks: Exercise[] = [];
  for (let lap = 0; lap < 3; lap++) {
    for (const m of live) {
      const w = m.words[lap];
      if (!w) continue;
      picks.push(
        pickExercise(
          `multi:${group.simp}:${w.t}`,
          [w.id, cat.chars.get(m.t)!.id],
          "Traditional spelling?",
          { token: { t: w.simp, ...(w.p ? { p: w.p } : {}), ...(w.z ? { z: w.z } : {}) }, ...(plainGloss(w.g) ? { sub: w.g } : {}) },
          face(w.t),
          m.rivals.map((o) => face(w.t.split(m.t).join(o))),
          seed + picks.length,
          { explain, layout: "list" },
        ),
      );
    }
  }
  return [...out, ...shuffle(picks.slice(0, 8), seed)];
}

// ---------------------------------------------------------------- progress and "what next"

/** 1 = met, 2 = known (FSRS Review state). Skipped items are in `skipped`. */
export type Mastery = { state: Map<number, 1 | 2>; skipped: Set<number> };
export const NO_MASTERY: Mastery = { state: new Map(), skipped: new Set() };
export type Tally = { total: number; seen: number; known: number };

export function tally(ids: number[], m: Mastery): Tally {
  let seen = 0;
  let known = 0;
  for (const id of ids) {
    const s = m.state.get(id);
    if (s) seen++;
    if (s === 2) known++;
  }
  return { total: ids.length, seen, known };
}

/** The next n entries to work on: never met first, then met but not yet known, then (all known) a seeded lap. */
export function nextUp<T>(list: T[], idOf: (x: T) => number, m: Mastery, n: number, seed = 0): T[] {
  const open = list.filter((x) => !m.skipped.has(idOf(x)));
  const fresh = open.filter((x) => !m.state.has(idOf(x)));
  const learning = open.filter((x) => m.state.get(idOf(x)) === 1);
  const out = [...fresh, ...learning].slice(0, n);
  if (out.length > 0 || open.length === 0) return out;
  const start = Math.abs(seed) % open.length;
  return Array.from({ length: Math.min(n, open.length) }, (_, i) => open[(start + i) % open.length]!);
}

export const SIZES = { compose: 8, words: 8, conv: 5, bwords: 10, multi: 3 } as const;
const FAMILY_PREVIEW = 8;

type FamilyRow = Tally & { key: string; p?: string; z?: string; g: string; members: string };
type ConvRow = {
  simp: string;
  trad: string;
  simpLabel: string;
  tradLabel: string;
  uses: number;
  g: string;
  state: 0 | 1 | 2;
  pairs: Array<[string, string]>;
};
type MultiRow = {
  simp: string;
  state: 0 | 1 | 2;
  drillable: boolean;
  members: Array<{ t: Token; state: 0 | 1 | 2; variantOf?: string; words: Array<{ simp: string; t: Token }> }>;
};
export type Overview = {
  build: {
    compose: Tally & { next: string[] };
    words: Tally & { next: string[] };
    sound: FamilyRow[];
    meaning: FamilyRow[];
  };
  bridge: {
    conversions: Tally & { next: string[]; all: ConvRow[] };
    words: Tally & { next: string[] };
    multi: Tally & { next: string[]; groups: MultiRow[] };
  };
};

const stateOf = (id: number | undefined, m: Mastery): 0 | 1 | 2 => (id === undefined ? 0 : (m.state.get(id) ?? 0));
const multiIds = (cat: Catalog, g: MultiGroup): number[] => liveMembers(g).map((x) => cat.chars.get(x.t)!.id);
const multiState = (cat: Catalog, g: MultiGroup, m: Mastery): 0 | 1 | 2 => {
  const t = tally(multiIds(cat, g), m);
  return t.total > 0 && t.known === t.total ? 2 : t.seen > 0 ? 1 : 0;
};
/** Next one-to-many groups: untouched first, then unfinished. */
export function nextMulti(cat: Catalog, m: Mastery, n: number, seed = 0): MultiGroup[] {
  const open = cat.multi.filter((g) => g.drillable);
  const fresh = open.filter((g) => multiState(cat, g, m) === 0);
  const learning = open.filter((g) => multiState(cat, g, m) === 1);
  const out = [...fresh, ...learning].slice(0, n);
  if (out.length > 0 || open.length === 0) return out;
  const start = Math.abs(seed) % open.length;
  return Array.from({ length: Math.min(n, open.length) }, (_, i) => open[(start + i) % open.length]!);
}

export function overview(cat: Catalog, m: Mastery): Overview {
  const idOfChar = (t: string) => cat.chars.get(t)!.id;
  const familyRow = (f: Family): FamilyRow => {
    const k = cat.chars.get(f.key)!;
    return {
      key: f.key,
      ...(k.p ? { p: k.p } : {}),
      ...(k.z ? { z: k.z } : {}),
      g: k.g,
      members: f.members.slice(0, FAMILY_PREVIEW).join(""),
      ...tally(f.members.map(idOfChar), m),
    };
  };
  const drillable = cat.multi.filter((g) => g.drillable);
  const multiKnown = drillable.filter((g) => multiState(cat, g, m) === 2).length;
  const multiSeen = drillable.filter((g) => multiState(cat, g, m) > 0).length;
  return {
    build: {
      compose: { ...tally(cat.compose.map(idOfChar), m), next: nextUp(cat.compose, idOfChar, m, SIZES.compose) },
      words: {
        ...tally(cat.wordBuild.map((w) => w.id), m),
        next: nextUp(cat.wordBuild, (w) => w.id, m, SIZES.words).map((w) => w.t),
      },
      sound: cat.sound.map(familyRow),
      meaning: cat.meaning.map(familyRow),
    },
    bridge: {
      conversions: {
        ...tally(cat.conversions.map((c) => c.id), m),
        next: nextUp(cat.conversions, (c) => c.id, m, SIZES.conv).map((c) => c.simp),
        all: cat.conversions.map((c) => {
          const label = convLabel(c);
          return {
            simp: c.simp,
            trad: c.trad,
            simpLabel: label.simp,
            tradLabel: label.trad,
            uses: c.uses,
            g: c.g,
            state: stateOf(c.id, m),
            pairs: c.examples.slice(0, 4).map((e): [string, string] => [cat.chars.get(e)!.simp, e]),
          };
        }),
      },
      words: {
        ...tally(cat.bridgeWords.map((w) => w.id), m),
        next: nextUp(cat.bridgeWords, (w) => w.id, m, SIZES.bwords).map((w) => w.t),
      },
      multi: {
        total: drillable.length,
        seen: multiSeen,
        known: multiKnown,
        next: nextMulti(cat, m, SIZES.multi).map((g) => g.simp),
        groups: cat.multi.map((g) => ({
          simp: g.simp,
          state: multiState(cat, g, m),
          drillable: g.drillable,
          members: g.members.map((x) => {
            const ch = cat.chars.get(x.t)!;
            return {
              t: tokenOfCh(ch),
              state: stateOf(ch.id, m),
              ...(x.variantOf ? { variantOf: x.variantOf } : {}),
              words: x.words.slice(0, 3).map((w) => ({ simp: w.simp, t: tokenOfCh(w) })),
            };
          }),
        })),
      },
    },
  };
}

export type FamilyDetail = {
  role: "phonetic" | "semantic";
  key: Token;
  members: Array<{
    t: Token;
    state: 0 | 1 | 2;
    regular: boolean;
    parts: Array<{ c: string; role?: Role; g?: string }>;
  }>;
};

export function familyDetail(cat: Catalog, fam: Family, m: Mastery): FamilyDetail {
  return {
    role: fam.role,
    key: tokenOfCh(cat.chars.get(fam.key)!),
    members: fam.members.map((t) => {
      const ch = cat.chars.get(t)!;
      return {
        t: tokenOfCh(ch),
        state: stateOf(ch.id, m),
        regular: fam.role === "semantic" || fam.regular.includes(t),
        parts: ch.parts.map((p) => {
          const g = cat.chars.get(p.c)?.g;
          return { c: p.c, ...(p.role ? { role: p.role } : {}), ...(g ? { g } : {}) };
        }),
      };
    }),
  };
}

export type PackKind = "compose" | "words" | "sound" | "meaning" | "conv" | "bwords" | "multi";

/** The exercises for one request: a section's next batch, or one family / conversion / group by key. */
export function packFor(
  cat: Catalog,
  m: Mastery,
  kind: PackKind,
  key: string | undefined,
  seed: number,
): { title: string; exercises: Exercise[] } | null {
  const idOfChar = (t: string) => cat.chars.get(t)!.id;
  switch (kind) {
    case "compose": {
      const exercises: Exercise[] = [];
      // A character whose parts cannot be made into a fair bank is passed over.
      for (const t of nextUp(cat.compose, idOfChar, m, SIZES.compose * 2, seed)) {
        if (exercises.length >= SIZES.compose) break;
        const ex = charExercise(cat, t, seed + exercises.length);
        if (ex) exercises.push(ex);
      }
      return { title: "Meaning + sound", exercises };
    }
    case "words": {
      const exercises: Exercise[] = [];
      for (const w of nextUp(cat.wordBuild, (x) => x.id, m, SIZES.words * 2, seed)) {
        if (exercises.length >= SIZES.words) break;
        const ex = wordExercise(cat, w, seed + exercises.length);
        if (ex) exercises.push(ex);
      }
      return { title: "Characters → words", exercises };
    }
    case "sound":
    case "meaning": {
      const fam = (kind === "sound" ? cat.sound : cat.meaning).find((f) => f.key === key);
      if (!fam) return null;
      return { title: `${kind === "sound" ? "Sound" : "Meaning"} family ${fam.key}`, exercises: familyExercises(cat, fam, seed) };
    }
    case "conv": {
      const list = key
        ? cat.conversions.filter((c) => c.simp === key)
        : nextUp(cat.conversions, (c) => c.id, m, SIZES.conv, seed);
      return { title: "简 → 繁 conversions", exercises: list.flatMap((c, i) => conversionExercises(cat, c, seed + i * 17)) };
    }
    case "bwords":
      return {
        title: "简 → 繁 words",
        exercises: bridgeWordExercises(cat, nextUp(cat.bridgeWords, (w) => w.id, m, SIZES.bwords, seed), seed),
      };
    case "multi": {
      const list = key ? cat.multi.filter((g) => g.simp === key) : nextMulti(cat, m, SIZES.multi, seed);
      return { title: "One simplified, several traditional", exercises: list.flatMap((g, i) => multiExercises(cat, g, seed + i * 17)) };
    }
  }
}

// ---------------------------------------------------------------- routes

export const build = new Hono<AppEnv>();

const CATALOG_TTL_MS = 10 * 60_000;
let cached: { at: number; cat: Promise<Catalog> } | null = null;

async function loadCatalog(env: Env): Promise<Catalog> {
  const [chars, links, words, radicals] = await Promise.all([
    env.DB.prepare(
      `SELECT id, kind, trad, pinyin, zhuyin, gloss, json_extract(data,'$.simp') simp,
              json_extract(data,'$.strokes') strokes, json_extract(data,'$.variantOf') variantOf
       FROM items WHERE kind IN ('char','component')`,
    ).all<CharIn>(),
    env.DB.prepare("SELECT char_item_id char, component_item_id comp, role, position FROM item_components").all<LinkIn>(),
    env.DB.prepare(
      `SELECT id, trad, pinyin, zhuyin, gloss, json_extract(data,'$.simp') simp,
              json_extract(data,'$.tbcl') tbcl, json_extract(data,'$.rank') rank, json_extract(data,'$.senses') senses
       FROM items WHERE kind = 'word'`,
    ).all<WordIn>(),
    env.DB.prepare("SELECT trad, gloss FROM items WHERE kind = 'radical'").all<RadicalIn>(),
  ]);
  return buildCatalog({
    chars: chars.results,
    links: links.results,
    words: words.results,
    radicals: radicals.results,
    bridge: BRIDGE_ROWS,
  });
}

/** The catalog only changes when the seed does, so one build serves the isolate for a while. */
function catalog(env: Env): Promise<Catalog> {
  if (!cached || Date.now() - cached.at > CATALOG_TTL_MS) {
    const cat = loadCatalog(env);
    cached = { at: Date.now(), cat };
    cat.catch(() => {
      cached = null;
    });
  }
  return cached.cat;
}

async function loadMastery(env: UEnv): Promise<Mastery> {
  const rows = await env.DB.prepare(
    "SELECT item_id id, json_extract(state,'$.state') st, COALESCE(source,'') source FROM mastery WHERE user_id = ?",
  )
    .bind(env.uid)
    .all<{ id: number; st: number | null; source: string }>();
  const m: Mastery = { state: new Map(), skipped: new Set() };
  for (const r of rows.results) {
    if (r.source === "skipped") m.skipped.add(r.id);
    else m.state.set(r.id, r.st === 2 ? 2 : 1);
  }
  return m;
}

// Both tabs in one call: counts, what comes next, and the lists the screen shows.
build.get("/overview", async (c) => {
  const [cat, m] = await Promise.all([catalog(c.env), loadMastery(ue(c))]);
  return c.json(overview(cat, m));
});

// One family in full, for its teaching view.
build.get("/family", async (c) => {
  const role = c.req.query("role") === "semantic" ? "semantic" : "phonetic";
  const [cat, m] = await Promise.all([catalog(c.env), loadMastery(ue(c))]);
  const fam = (role === "phonetic" ? cat.sound : cat.meaning).find((f) => f.key === c.req.query("key"));
  if (!fam) return c.json({ error: "no such family" }, 404);
  return c.json(familyDetail(cat, fam, m));
});

// Readings and glosses of parts, for the build_char renderer (its parts carry no reading).
build.get("/parts", async (c) => {
  const cat = await catalog(c.env);
  const parts: Record<string, Token> = {};
  for (const ch of [...(c.req.query("c") ?? "")].slice(0, 12)) {
    const hit = cat.chars.get(ch);
    if (hit) parts[ch] = tokenOfCh(hit);
  }
  return c.json({ parts });
});

const KINDS: PackKind[] = ["compose", "words", "sound", "meaning", "conv", "bwords", "multi"];

// A drill pack: { kind, key? } — a section's next batch, or one family / conversion / group.
build.post("/pack", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { kind?: string; key?: string; seed?: number } | null;
  const kind = KINDS.find((k) => k === body?.kind);
  if (!kind) return c.json({ error: `kind: ${KINDS.join(" | ")}` }, 400);
  const [cat, m] = await Promise.all([catalog(c.env), loadMastery(ue(c))]);
  const seed = Number.isInteger(body?.seed) ? (body!.seed as number) : randomSeed();
  const made = packFor(cat, m, kind, typeof body?.key === "string" ? body.key : undefined, seed);
  if (!made || made.exercises.length === 0) return c.json({ empty: true });
  return c.json({ pack: Pack.parse(drillPack(made.title, made.exercises)) });
});
