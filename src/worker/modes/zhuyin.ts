// /api/zhuyin — the Zhuyin mode: a path through the 37 symbols (taught from
// pinyin), tone marks, the spelling rules that differ from pinyin, reading and
// typing real words, and the timed sprint that unlocks zhuyin-only readings.
// Mounted from src/worker/index.ts.
//
// Every drill is built on demand from the commonest words in `items` (lowest
// TBCL level, then lowest frequency rank). The builders are pure — rows and a
// seed in, exercises out — so tests can run them without a database.
import { Hono } from "hono";
import { anyPinyinToZhuyin, numberedToMarked } from "../../../shared/pinyin";
import { Pack, type Exercise, type PickFace } from "../../../shared/schemas";
import { cardState, type Grade } from "../../../shared/srs";
import {
  confusedWith,
  draftText,
  formatZhuyinSyllable,
  nearMissSyllables,
  parseZhuyinSyllable,
  pinyinBase,
  pinyinLabel,
  splitZhuyin,
  sprintPassed,
  symbolsInGroup,
  symbolsOf,
  ZHUYIN,
  ZHUYIN_EXTRA_STEPS,
  ZHUYIN_GROUPS,
  ZHUYIN_ID_BASE,
  ZHUYIN_SPRINT,
  ZHUYIN_STEP_PASS,
  ZHUYIN_TONES,
  zhuyinIds,
  zhuyinItemId,
  zhuyinSymbol,
  zhuyinSyllableToPinyin,
  zhuyinToPinyin,
  type Tone,
  type ZhuyinDraft,
  type ZhuyinSyllable,
  type ZhuyinSymbol,
} from "../../../shared/zhuyin";
import { recordAttempts, type AttemptInput } from "../attempts";
import { type AppEnv, ue, type UEnv } from "../env";
import { cleanGloss, drillPack, getSetting, randomSeed, setSetting, shuffle, withAnswer } from "../lib";

// ---------- the word pool ----------

export type WordRow = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  /** JSON array: every reading of the character (single-character words only). */
  readings?: string | null;
  /** How many word rows share this spelling (more than one = more than one reading). */
  dup?: number | null;
};

export type PoolWord = {
  id: number;
  t: string;
  p: string; // lower-case tone-marked pinyin, syllables space-separated
  z: string; // canonical zhuyin
  g: string; // short gloss
  syls: Array<{ z: string; p: string }>;
};

const HAN_ONLY = /^[㐀-鿿]+$/;

/** A gloss short enough to be an answer option. */
export function shortGloss(gloss: string): string {
  const g = cleanGloss(gloss).replace(/^(\([^)]*\)\s*)+/, "");
  const senses = g.split(/;\s*/).filter(Boolean);
  const two = senses.slice(0, 2).join("; ");
  return ((two.length <= 30 ? two : senses[0]) ?? g).trim();
}

/**
 * Rows → words safe to drill a reading on, in the order given. Dropped: words
 * whose pinyin and zhuyin disagree, anything that is not one syllable per
 * character, and words with more than one reading on record — a character
 * shown alone is only fair when it can be read one way.
 */
export function toPool(rows: WordRow[]): PoolWord[] {
  const out: PoolWord[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.pinyin || !r.zhuyin || !r.gloss || !HAN_ONLY.test(r.trad) || seen.has(r.trad)) continue;
    if ((r.dup ?? 1) > 1) continue;
    const zs = splitZhuyin(r.zhuyin);
    if (zs.length !== [...r.trad].length) continue;
    const ps = zs.map(zhuyinSyllableToPinyin);
    if (ps.some((p) => p === null)) continue;
    const p = ps.join(" ");
    if (p !== r.pinyin.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ")) continue;
    if (zs.length === 1 && r.readings) {
      try {
        const all = new Set((JSON.parse(r.readings) as string[]).map((x) => x.toLowerCase()));
        if (all.size > 1) continue;
      } catch {
        continue;
      }
    }
    const g = shortGloss(r.gloss);
    if (!g || g.length > 30) continue; // particles and the like: no gloss that fits an option
    seen.add(r.trad);
    out.push({ id: r.id, t: r.trad, p, z: zs.join(" "), g, syls: zs.map((z, i) => ({ z, p: ps[i]! })) });
  }
  return out;
}

// Per user: the pool leaves out the words that user skipped.
const poolCache = new Map<number, { at: number; pool: PoolWord[] }>();

/** The commonest words: TBCL level 1–2, by level then frequency rank. */
async function loadPool(env: UEnv): Promise<PoolWord[]> {
  const cached = poolCache.get(env.uid);
  if (cached && Date.now() - cached.at < 60_000) return cached.pool;
  const rows = await env.DB.prepare(
    `SELECT w.id, w.trad, w.pinyin, w.zhuyin, w.gloss,
       (SELECT json_extract(c.data, '$.readings') FROM items c WHERE c.kind = 'char' AND c.trad = w.trad LIMIT 1) readings,
       (SELECT count(*) FROM items d WHERE d.kind = 'word' AND d.trad = w.trad) dup
     FROM items w
     WHERE w.kind = 'word' AND w.zhuyin IS NOT NULL AND w.gloss IS NOT NULL
       AND CAST(json_extract(w.data, '$.tbcl') AS INTEGER) <= 2
       AND NOT EXISTS (SELECT 1 FROM mastery m WHERE m.user_id = ? AND m.item_id = w.id AND m.source = 'skipped')
     ORDER BY CAST(json_extract(w.data, '$.tbcl') AS INTEGER),
       COALESCE(CAST(json_extract(w.data, '$.rank') AS INTEGER), 999999), w.id
     LIMIT 600`,
  )
    .bind(env.uid)
    .all<WordRow>();
  const pool = toPool(rows.results);
  poolCache.set(env.uid, { at: Date.now(), pool });
  return pool;
}

// ---------- pieces ----------

type PickEx = Extract<Exercise, { type: "pick" }>;
type TypeEx = Extract<Exercise, { type: "zhuyin_type" }>;

const sym = (s: string): ZhuyinSymbol => zhuyinSymbol(s)!;
const parse = (z: string): ZhuyinSyllable => parseZhuyinSyllable(z)!;
const glyphFace = (s: string): PickFace => ({ glyph: { c: s, form: "modern", n: 0 } });
const textFace = (text: string, sub?: string): PickFace => (sub ? { text, sub } : { text });
/** Zhuyin as an answer face: a wide gap between syllables, so a tone mark and
 *  the next syllable's neutral dot cannot be read as one. */
const zyFace = (z: string, sub?: string): PickFace => textFace(z.replace(/ /g, "\u2003"), sub);
const soundFace = (z: ZhuyinSymbol): PickFace => {
  const l = pinyinLabel(z);
  return textFace(l.text, l.sub);
};
const wordFace = (w: PoolWord): PickFace => ({ token: { t: w.t }, sub: w.g, hideReading: true });
const faceKey = (f: PickFace): string => f.glyph?.c ?? f.token?.t ?? f.text ?? "";

/** A seed of its own for placing the answer (murmur3's finalizer). The seed that
 *  chose the distractors also decides whether one was dropped as a duplicate; reusing
 *  it to place the answer would make the answer's slot predictable in those cases. */
function placeSeed(seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A seeded pick of up to n entries, order shuffled. */
function take<T>(arr: T[], n: number, seed: number): T[] {
  return shuffle([...arr], seed).slice(0, n);
}

/** Build a `pick`, or null when fewer than two distinct options are left. */
function pick(
  id: string,
  itemIds: number[],
  prompt: string,
  stem: PickFace | undefined,
  answer: PickFace,
  wrong: PickFace[],
  seed: number,
  extra: { say?: string; explain?: string; layout?: "list" | "grid" } = {},
): PickEx | null {
  const keys = new Set([faceKey(answer)]);
  const distractors: PickFace[] = [];
  for (const f of wrong) {
    const k = faceKey(f);
    if (!k || keys.has(k) || distractors.length >= 5) continue;
    keys.add(k);
    distractors.push(f);
  }
  if (distractors.length === 0) return null;
  const placed = withAnswer(answer, distractors, placeSeed(seed));
  return {
    id,
    itemIds,
    type: "pick",
    prompt,
    ...(stem ? { stem } : {}),
    ...(extra.say ? { say: extra.say } : {}),
    options: placed.options,
    answer: placed.answer,
    ...(extra.explain ? { explain: extra.explain } : {}),
    layout: extra.layout ?? "list",
  };
}

function typeEx(id: string, word: TypeEx["word"], answer: string, say: boolean): TypeEx {
  return { id, itemIds: zhuyinIds(answer), type: "zhuyin_type", word, answer, say, showWord: true };
}

const keep = <T>(xs: Array<T | null>): T[] => xs.filter((x): x is T => x !== null);

/** One syllable of `z` replaced. */
function withSyllable(syls: string[], i: number, syl: string): string {
  return syls.map((s, j) => (j === i ? syl : s)).join(" ");
}

/**
 * Wrong spellings of a word, each one syllable off: a tone changed, or a
 * symbol swapped for one it gets confused with. Alternates the two kinds.
 */
export function nearMissWords(z: string, n: number, seed: number): string[] {
  const syls = splitZhuyin(z);
  const tones: string[] = [];
  const swaps: string[] = [];
  syls.forEach((syl, i) => {
    const near = nearMissSyllables(syl);
    const neutral = parse(syl).tone === 5;
    // A dot on a syllable that carries a full tone is not a mistake anyone makes.
    for (const t of near.tones) if (neutral || !t.startsWith("˙")) tones.push(withSyllable(syls, i, t));
    for (const s of near.swaps) swaps.push(withSyllable(syls, i, s));
  });
  const a = shuffle(tones, seed);
  const b = shuffle(swaps, seed + 1);
  const out: string[] = [];
  while (out.length < n && (a.length > 0 || b.length > 0)) {
    const next = (out.length % 2 === 0 ? b.shift() ?? a.shift() : a.shift() ?? b.shift())!;
    if (next !== z && !out.includes(next)) out.push(next);
  }
  return out;
}

const single = (w: PoolWord): boolean => w.syls.length === 1;

/** Single-character words whose syllable has `s` in its own slot — things to say out loud for it. */
function heardIn(pool: PoolWord[], s: ZhuyinSymbol): PoolWord[] {
  return pool.filter((w) => single(w) && parse(w.z)[s.kind] === s.s).slice(0, 8);
}

// ---------- step: a group of symbols ----------

/** The other options next to `target`: its own group, topped up to four with
 *  already-taught symbols of the same kind (the ones it is confused with first). */
function rivals(target: ZhuyinSymbol, seed: number): ZhuyinSymbol[] {
  const out = symbolsInGroup(target.group).filter((z) => z.s !== target.s);
  const taught = ZHUYIN.filter((z) => z.group < target.group && z.kind === target.kind);
  const extra = [...confusedWith(target.s).map(sym).filter((z) => taught.includes(z)), ...shuffle([...taught], seed)];
  for (const z of extra) {
    if (out.length >= 3) break;
    if (!out.includes(z)) out.push(z);
  }
  return out;
}

// No listening drill for initials: a starting consonant is too hard to pick out
// by ear from the device voice (owner's call, 2026-12-15).
const HEAR_PROMPT: Record<Exclude<ZhuyinSymbol["kind"], "initial">, string> = {
  medial: "Listen — which of these is in it?",
  final: "Listen — which sound does it end with?",
};

function symbolLine(z: ZhuyinSymbol): string {
  const zy = anyPinyinToZhuyin(z.example.p);
  return `${z.s} = ${z.pinyin} · ${z.example.t} ${z.example.p}${zy ? ` ${zy}` : ""} (${z.example.g})${z.note ? ` — ${z.note}` : ""}`;
}

function readSymbol(z: ZhuyinSymbol, others: ZhuyinSymbol[], id: string, seed: number): PickEx | null {
  return pick(id, [zhuyinItemId(z.s)!], "What sound is this?", glyphFace(z.s), soundFace(z), others.map(soundFace), seed, {
    explain: symbolLine(z),
    layout: "grid",
  });
}

function findSymbol(z: ZhuyinSymbol, others: ZhuyinSymbol[], id: string, seed: number): PickEx | null {
  return pick(id, [zhuyinItemId(z.s)!], "Which symbol is it?", soundFace(z), glyphFace(z.s), others.map((o) => glyphFace(o.s)), seed, {
    explain: symbolLine(z),
    layout: "grid",
  });
}

function hearSymbol(z: ZhuyinSymbol, others: ZhuyinSymbol[], pool: PoolWord[], id: string, seed: number): PickEx | null {
  if (z.kind === "initial") return null;
  const heard = take(heardIn(pool, z), 1, seed)[0];
  const say = heard?.t ?? z.example.t;
  const explain = heard ? `${heard.t} ${heard.p} = ${heard.z} (${heard.g})` : symbolLine(z);
  return pick(id, [zhuyinItemId(z.s)!], HEAR_PROMPT[z.kind], undefined, glyphFace(z.s), others.map((o) => glyphFace(o.s)), seed, {
    say,
    explain,
    layout: "grid",
  });
}

/** Read it, find it, hear it (medials and finals only), key it — for each symbol of the group — then two from earlier groups. */
export function groupDrill(n: number, pool: PoolWord[], seed: number): Exercise[] {
  const group = symbolsInGroup(n);
  const out: Exercise[] = [];
  const round = (k: number) => shuffle([...group], seed + k);
  round(1).forEach((z, i) => out.push(...keep([readSymbol(z, rivals(z, seed + i), `g${n}-read-${z.s}`, seed + i)])));
  round(2).forEach((z, i) => out.push(...keep([findSymbol(z, rivals(z, seed + 10 + i), `g${n}-find-${z.s}`, seed + 10 + i)])));
  round(3).forEach((z, i) =>
    out.push(...keep([hearSymbol(z, rivals(z, seed + 20 + i), pool, `g${n}-hear-${z.s}`, seed + 20 + i)])),
  );
  round(4).forEach((z) => out.push(typeEx(`g${n}-key-${z.s}`, { t: z.s }, z.s, false)));
  const earlier = ZHUYIN.filter((z) => z.group < n);
  take(earlier, 2, seed + 30).forEach((z, i) => out.push(...keep([mixPick(z, `g${n}-back-${z.s}`, seed + 30 + i, i % 2 === 0)])));
  return out;
}

/** A symbol against the ones it is confused with, whatever their group. */
function mixPick(z: ZhuyinSymbol, id: string, seed: number, read: boolean): PickEx | null {
  const sameKind = shuffle(ZHUYIN.filter((o) => o.kind === z.kind && o.s !== z.s), seed);
  const others = [...new Set([...confusedWith(z.s).map(sym), ...sameKind])].slice(0, 3);
  return read ? readSymbol(z, others, id, seed) : findSymbol(z, others, id, seed);
}

/** Review of chosen symbols (the due and the shaky ones): read and find, against look-alikes. */
export function mixDrill(symbols: string[], seed: number): Exercise[] {
  const out: Exercise[] = [];
  shuffle([...symbols], seed).forEach((s, i) => {
    const z = zhuyinSymbol(s);
    if (z) out.push(...keep([mixPick(z, `mix-${i}-${s}`, seed + i, i % 2 === 0)]));
  });
  return out;
}

// ---------- step: tones ----------

const toneVariants = (p: ZhuyinDraft, tones: Tone[]): string[] => tones.map((tone) => formatZhuyinSyllable({ ...p, tone }));

/** Spellings of a word that get its neutral syllable wrong. */
function neutralMisses(syls: string[], k: number): string[] {
  const j = k === 0 ? 1 : 0; // a neighbour that carries a full tone
  const a = parse(syls[k]!);
  const b = parse(syls[j]!);
  const out = [
    withSyllable(syls, k, formatZhuyinSyllable({ ...a, tone: 1 })), // the dot ignored: read as first tone
    syls.map((s, i) => (i === k ? formatZhuyinSyllable({ ...a, tone: b.tone }) : i === j ? formatZhuyinSyllable({ ...b, tone: 5 }) : s)).join(" "), // the dot given to the wrong syllable
    withSyllable(syls, k, formatZhuyinSyllable({ ...a, tone: b.tone === 4 ? 2 : 4 })),
  ];
  return [...new Set(out)].filter((z) => z !== syls.join(" "));
}

/** Tone marks: mostly what differs from pinyin — the unmarked first tone and the dot in front. */
export function toneDrill(pool: PoolWord[], seed: number): Exercise[] {
  const singles = pool.filter((w) => single(w) && parse(w.z).tone !== 5).slice(0, 160);
  const ofTone = (t: number, k: number) => take(singles.filter((w) => parse(w.z).tone === t), 3, seed + t * 7 + k);
  const neutral = take(
    pool.filter((w) => w.syls.length === 2 && w.syls.some((s) => parse(s.z).tone === 5)).slice(0, 40),
    4,
    seed + 3,
  );
  const out: Array<Exercise | null> = [];
  const explain = (w: PoolWord) => `${w.t} ${w.p} = ${w.z} (${w.g})`;
  const ladder: Tone[] = [1, 2, 3, 4, 5];

  // Zhuyin → pinyin: which tone is written here?
  for (const [t, w] of [1, 3, 1, 4, 2].map((t, i) => [t, ofTone(t, 0)[i % 3]] as const)) {
    if (!w) continue;
    const forms = toneVariants(parse(w.z), ladder).filter((z) => z !== w.z);
    out.push(
      pick(`tone-read-${w.t}`, [], "Read it — which pinyin?", zyFace(w.z), textFace(w.p), forms.map((z) => textFace(zhuyinSyllableToPinyin(z)!)), seed + t + w.id, {
        explain: `${explain(w)}${t === 1 ? " — first tone has no mark." : ""}`,
      }),
    );
  }
  // Pinyin → zhuyin.
  for (const [t, w] of [1, 2, 3].map((t) => [t, ofTone(t, 5)[0]] as const)) {
    if (!w || out.some((e) => e?.id === `tone-read-${w.t}`)) continue;
    const forms = toneVariants(parse(w.z), ladder).filter((z) => z !== w.z);
    out.push(
      pick(`tone-spell-${w.t}`, [], "Spell it in zhuyin", textFace(w.p), zyFace(w.z), forms.map((z) => zyFace(z)), seed + 40 + t, {
        explain: explain(w),
        layout: "grid",
      }),
    );
  }
  // Hear → zhuyin.
  for (const [t, w] of [4, 2, 3].map((t) => [t, ofTone(t, 9)[1] ?? ofTone(t, 9)[0]] as const)) {
    if (!w) continue;
    const forms = toneVariants(parse(w.z), [1, 2, 3, 4]).filter((z) => z !== w.z);
    out.push(
      pick(`tone-hear-${w.t}`, [], "Listen — which is it?", undefined, zyFace(w.z), forms.map((z) => zyFace(z)), seed + 60 + t, {
        say: w.t,
        explain: explain(w),
        layout: "grid",
      }),
    );
  }
  // The neutral tone, inside real words: the dot goes in front.
  neutral.forEach((w, i) => {
    const syls = w.syls.map((s) => s.z);
    const misses = neutralMisses(syls, syls.findIndex((s) => parse(s).tone === 5));
    const note = `${explain(w)} — the dot ˙ in front marks the neutral tone.`;
    out.push(
      i % 2 === 0
        ? pick(`tone-dot-read-${w.t}`, [], "Read it — which pinyin?", zyFace(w.z), textFace(w.p), misses.map((z) => textFace(zhuyinToPinyin(z)!)), seed + 80 + i, { explain: note })
        : pick(`tone-dot-spell-${w.t}`, [], "Spell it in zhuyin", textFace(w.p, `${w.t} · ${w.g}`), zyFace(w.z), misses.map((z) => zyFace(z)), seed + 80 + i, { explain: note }),
    );
  });
  return keep(out);
}

// ---------- step: spelling rules ----------

export type Rule = { id: string; title: string; text: string; match: (p: ZhuyinSyllable) => boolean };

const rime = (p: ZhuyinDraft): string => p.medial + p.final;

/** Where zhuyin spelling parts from pinyin. Examples and drills are found in the word pool by `match`. */
export const RULES: Rule[] = [
  {
    id: "whole",
    title: "ㄓ ㄔ ㄕ ㄖ ㄗ ㄘ ㄙ stand alone",
    text: "zhi chi shi ri zi ci si: the initial is the whole syllable. No ㄧ is written.",
    match: (p) => !p.medial && !p.final,
  },
  {
    id: "glides",
    title: "ㄧ ㄨ ㄩ are yi, wu, yu",
    text: "Alone they are yi wu yu. In front of a final they are pinyin y-, w-, yu-: ㄧㄝ ye, ㄨㄛ wo, ㄩㄝ yue.",
    match: (p) => !p.initial && !!p.medial,
  },
  {
    id: "short",
    title: "-iu, -ui, -un hide a vowel",
    text: "Pinyin shortens them; zhuyin writes them out: iu = ㄧㄡ, ui = ㄨㄟ, un = ㄨㄣ.",
    match: (p) => !!p.initial && ["ㄧㄡ", "ㄨㄟ", "ㄨㄣ"].includes(rime(p)),
  },
  {
    id: "nasal",
    title: "in, ing, ong, iong",
    text: "A glide plus ㄣ or ㄥ: in = ㄧㄣ, ing = ㄧㄥ, ong = ㄨㄥ, iong = ㄩㄥ.",
    match: (p) => !!p.initial && ["ㄧㄣ", "ㄧㄥ", "ㄨㄥ", "ㄩㄥ"].includes(rime(p)),
  },
  {
    id: "umlaut",
    title: "ü is always ㄩ",
    text: "After j q x (and in yu) pinyin writes u but means ü. Zhuyin never hides it: qu = ㄑㄩ, xue = ㄒㄩㄝ.",
    match: (p) => p.medial === "ㄩ" && "ㄐㄑㄒ".includes(p.initial || "-"),
  },
  {
    id: "vowels",
    title: "Three symbols for e and o",
    text: "ㄜ is the e of he. ㄝ is the e of ie and üe. ㄛ is o — and the o of uo.",
    match: (p) => p.final === "ㄝ" || p.final === "ㄛ",
  },
];

const NAIVE_INITIAL: Array<[string, string]> = [
  ["zh", "ㄓ"], ["ch", "ㄔ"], ["sh", "ㄕ"], ["y", "ㄧ"], ["w", "ㄨ"],
  ...ZHUYIN.filter((z) => z.kind === "initial" && z.pinyin.length === 1).map((z) => [z.pinyin, z.s] as [string, string]),
];
const NAIVE_REST: Array<[string, string]> = [
  ["ang", "ㄤ"], ["eng", "ㄥ"], ["ong", "ㄛㄥ"], ["ai", "ㄞ"], ["ei", "ㄟ"], ["ao", "ㄠ"], ["ou", "ㄡ"],
  ["an", "ㄢ"], ["en", "ㄣ"], ["er", "ㄦ"], ["ng", "ㄥ"], ["a", "ㄚ"], ["o", "ㄛ"], ["e", "ㄜ"], ["ê", "ㄝ"],
  ["i", "ㄧ"], ["u", "ㄨ"], ["ü", "ㄩ"], ["n", "ㄣ"],
];

/** Pinyin spelled into zhuyin letter by letter — the mistake the rules exist to prevent ("liu" → ㄌㄧㄨ). */
export function naiveZhuyin(base: string): string {
  let rest = base;
  let out = "";
  const ini = NAIVE_INITIAL.find(([k]) => rest.startsWith(k));
  if (ini) {
    out += ini[1];
    rest = rest.slice(ini[0].length);
  }
  while (rest) {
    const hit = NAIVE_REST.find(([k]) => rest.startsWith(k));
    if (!hit) return "";
    out += hit[1];
    rest = rest.slice(hit[0].length);
  }
  return out;
}

/** Zhuyin read into pinyin symbol by symbol — the same mistake the other way ("ㄌㄧㄡ" → "liou"). */
export function naivePinyin(p: ZhuyinDraft): string {
  return [...draftText(p)].map((s) => (s === "ㄝ" ? "e" : sym(s).pinyin)).join("");
}

const withTone = (body: string, tone: Tone): string => (tone === 5 ? "˙" + body : body + (ZHUYIN_TONES[tone - 1]?.mark ?? ""));

type RuleExample = { w: PoolWord; i: number }; // syllable i of word w

function ruleExamples(rule: Rule, pool: PoolWord[], n: number): RuleExample[] {
  const out: RuleExample[] = [];
  const bodies = new Set<string>();
  // Single characters first: the word is the syllable.
  for (const w of [...pool.filter(single), ...pool.filter((x) => !single(x))]) {
    const i = w.syls.findIndex((s) => rule.match(parse(s.z)));
    if (i < 0) continue;
    const body = draftText(parse(w.syls[i]!.z));
    if (bodies.has(body)) continue;
    bodies.add(body);
    out.push({ w, i });
    if (out.length >= n) break;
  }
  return out;
}

/** Each rule both ways: spell the pinyin, read the zhuyin — with the letter-by-letter spelling as a trap. */
export function ruleDrill(pool: PoolWord[], seed: number): Exercise[] {
  const out: Array<Exercise | null> = [];
  RULES.forEach((rule, r) => {
    // To spell: a syllable whose letter-by-letter spelling is wrong, when the rule has one.
    const found = take(ruleExamples(rule, pool, 10), 10, seed + r);
    const trapped = (ex: RuleExample) => {
      const p = parse(ex.w.syls[ex.i]!.z);
      return naiveZhuyin(pinyinBase(p) ?? "") !== draftText(p);
    };
    const a = found.find(trapped) ?? found[0];
    const b = found.find((ex) => ex !== a);
    const ask = (ex: RuleExample | undefined, spell: boolean) => {
      if (!ex) return;
      const syl = ex.w.syls[ex.i]!;
      const p = parse(syl.z);
      const base = pinyinBase(p)!;
      const near = nearMissSyllables(syl.z);
      const context = single(ex.w) ? `${ex.w.t} · ${ex.w.g}` : `in ${ex.w.t} · ${ex.w.g}`;
      const explain = `${syl.p} = ${syl.z}. ${rule.text}`;
      const ids = zhuyinIds(syl.z);
      if (spell) {
        const trap = naiveZhuyin(base);
        const wrong = [...(trap ? [withTone(trap, p.tone)] : []), ...near.swaps, ...near.tones.filter((t) => !t.startsWith("˙"))];
        out.push(pick(`rule-${rule.id}-spell-${syl.z}`, ids, "Spell it in zhuyin", textFace(syl.p, context), zyFace(syl.z), wrong.slice(0, 4).map((z) => zyFace(z)), seed + r, { explain, layout: "grid" }));
      } else {
        const trap = numberedToMarked(`${naivePinyin(p)}${p.tone}`);
        const wrong = [...(trap ? [trap] : []), ...keep(near.swaps.map(zhuyinSyllableToPinyin)), ...keep(near.tones.filter((t) => !t.startsWith("˙")).map(zhuyinSyllableToPinyin))];
        out.push(pick(`rule-${rule.id}-read-${syl.z}`, ids, "Read it — which pinyin?", zyFace(syl.z, context), textFace(syl.p), wrong.slice(0, 4).map((x) => textFace(x)), seed + r + 50, { explain, layout: "grid" }));
      }
    };
    ask(a, true);
    ask(b ?? a, false);
  });
  return keep(out);
}

// ---------- step: reading real words ----------

/** Other words to stand next to `w`: same length, a different sound, the most alike first. */
function lookalikeWords(w: PoolWord, pool: PoolWord[], n: number, seed: number): PoolWord[] {
  const mine = new Set(symbolsOf(w.z));
  const scored = shuffle(
    pool.filter((o) => o.t !== w.t && o.z !== w.z && o.g !== w.g && o.syls.length === w.syls.length),
    seed,
  ).map((o) => ({ o, score: symbolsOf(o.z).filter((s) => mine.has(s)).length }));
  scored.sort((x, y) => y.score - x.score);
  const out: PoolWord[] = [];
  for (const { o } of scored) {
    if (out.some((x) => x.z === o.z || x.g === o.g)) continue;
    out.push(o);
    if (out.length >= n) break;
  }
  return out;
}

export type WordAsk = "z2w" | "z2g" | "w2z" | "g2z" | "z2p" | "p2z";

/** One question on a real word. `z2w`: zhuyin → the word; `w2z`: the word → its zhuyin; and so on. */
export function wordPick(w: PoolWord, ask: WordAsk, pool: PoolWord[], id: string, seed: number): PickEx | null {
  const ids = zhuyinIds(w.z);
  const explain = `${w.t} ${w.p} = ${w.z} (${w.g})`;
  const misses = () => [...nearMissWords(w.z, 2, seed), ...lookalikeWords(w, pool, 1, seed).map((o) => o.z), ...nearMissWords(w.z, 4, seed + 9)];
  switch (ask) {
    case "z2w":
      return pick(id, ids, "Read it — which word?", zyFace(w.z), wordFace(w), lookalikeWords(w, pool, 3, seed).map(wordFace), seed, { explain, layout: "grid" });
    case "z2g":
      return pick(id, ids, "Read it — what does it mean?", zyFace(w.z), textFace(w.g), lookalikeWords(w, pool, 3, seed).map((o) => textFace(o.g)), seed, { explain });
    case "w2z":
      return pick(id, ids, "Which zhuyin is it?", wordFace(w), zyFace(w.z), misses().slice(0, 3).map((z) => zyFace(z)), seed, { explain });
    case "g2z":
      return pick(id, ids, "Which zhuyin says it?", textFace(w.g), zyFace(w.z), lookalikeWords(w, pool, 3, seed).map((o) => zyFace(o.z)), seed, { explain });
    case "z2p":
      return pick(id, ids, "Read it — which pinyin?", zyFace(w.z), textFace(w.p), keep(misses().map(zhuyinToPinyin)).slice(0, 3).map((p) => textFace(p)), seed, { explain });
    case "p2z":
      return pick(id, ids, "Spell it in zhuyin", textFace(w.p), zyFace(w.z), misses().slice(0, 3).map((z) => zyFace(z)), seed, { explain });
  }
}

/** Common words in zhuyin only → the word or its meaning, and back. */
export function wordDrill(pool: PoolWord[], seed: number, count = 12): Exercise[] {
  const top = pool.slice(0, 150);
  const asks: WordAsk[] = ["z2w", "z2g", "w2z", "g2z"];
  return keep(take(top, count + 4, seed).map((w, i) => wordPick(w, asks[i % asks.length]!, top, `word-${asks[i % asks.length]}-${w.t}`, seed + i))).slice(0, count);
}

// ---------- steps: typing ----------

/** Pinyin syllables to key in — chosen so the run touches as many keys as it can. */
export function keysDrill(pool: PoolWord[], seed: number, count = 10): Exercise[] {
  const bySyl = new Map<string, string>();
  for (const w of pool.slice(0, 250)) for (const s of w.syls) if (!bySyl.has(s.z)) bySyl.set(s.z, s.p);
  const all = shuffle([...bySyl.entries()], seed);
  const covered = new Set<string>();
  const chosen: Array<[string, string]> = [];
  for (const e of all) {
    if (chosen.length >= count) break;
    const fresh = symbolsOf(e[0]).filter((s) => !covered.has(s));
    if (fresh.length === 0) continue;
    fresh.forEach((s) => covered.add(s));
    chosen.push(e);
  }
  for (const e of all) {
    if (chosen.length >= count) break;
    if (!chosen.includes(e)) chosen.push(e);
  }
  return chosen.map(([z, p]) => typeEx(`keys-${z}`, { t: p }, z, false));
}

/** Dictation: see and hear a common word, type its zhuyin. */
export function typeDrill(pool: PoolWord[], seed: number, count = 8): Exercise[] {
  const top = pool.slice(0, 150);
  const one = take(top.filter(single), Math.ceil(count / 2), seed);
  const two = take(top.filter((w) => w.syls.length === 2), count - one.length, seed + 1);
  return [...one, ...two].map((w) => typeEx(`type-${w.t}`, { t: w.t, p: w.p, g: w.g }, w.z, true));
}

// ---------- the sprint ----------

/** The sprint deck: two reading questions, then one to type, over the commonest words. */
export function sprintDeck(pool: PoolWord[], seed: number, count = 60): Exercise[] {
  const top = pool.slice(0, 180);
  const words = shuffle([...top], seed);
  const short = shuffle(top.filter((w) => w.syls.length <= 2), seed + 1);
  const reads: WordAsk[] = ["z2p", "z2w", "p2z"]; // no meaning questions: a dictionary gloss is too loose to race on
  const out: Exercise[] = [];
  let r = 0;
  let t = 0;
  for (let i = 0; out.length < count && i < count * 3; i++) {
    if (i % 3 === 2) {
      const w = short[t++ % short.length];
      if (w) out.push({ ...typeEx(`s${i}-type-${w.t}`, { t: w.t, p: w.p, g: w.g }, w.z, false) });
    } else {
      const w = words[r % words.length];
      const ask = reads[r % reads.length]!;
      r++;
      const ex = w ? wordPick(w, ask, top, `s${i}-${ask}-${w.t}`, seed + i) : null;
      if (ex) out.push(ex);
    }
  }
  return out;
}

/** How fast a right answer was, as an FSRS grade. */
export function sprintGrade(type: string, ms: number, syllables: number): Grade {
  const per = type === "zhuyin_type" ? ms / Math.max(1, syllables) : ms;
  const [fast, slow] = type === "zhuyin_type" ? [3000, 7000] : [3000, 6500];
  return per <= fast ? "easy" : per <= slow ? "good" : "hard";
}

// ---------- routes ----------

export const zhuyin = new Hono<AppEnv>();

const UNLOCK_KEY = "zhuyin.unlocked";
const STEPS_KEY = "zhuyin.steps";
const LAST_ID = ZHUYIN_ID_BASE + ZHUYIN.length - 1;

type StepRecord = { runs: number; best: number; at: number };
type Unlock = { at: number; correct: number };

async function symbolStates(env: UEnv): Promise<Array<{ s: string; id: number; state: number; seen: boolean; due: boolean }>> {
  const rows = await env.DB.prepare(
    "SELECT item_id, state, due_at FROM mastery WHERE user_id = ? AND item_id BETWEEN ? AND ? AND COALESCE(source, '') != 'skipped'",
  )
    .bind(env.uid, ZHUYIN_ID_BASE, LAST_ID)
    .all<{ item_id: number; state: string; due_at: number | null }>();
  const by = new Map(rows.results.map((r) => [r.item_id, r]));
  const now = Math.floor(Date.now() / 1000);
  return ZHUYIN.map((z, i) => {
    const m = by.get(ZHUYIN_ID_BASE + i);
    return {
      s: z.s,
      id: ZHUYIN_ID_BASE + i,
      state: m ? cardState(m.state) : 0,
      seen: !!m,
      due: !!m && m.due_at !== null && m.due_at <= now,
    };
  });
}

// Where the learner stands: every symbol's state, finished steps, the sprint record,
// and the teaching examples (found in the word pool, never hand-typed).
zhuyin.get("/", async (c) => {
  const env = ue(c);
  const [symbols, steps, unlock, pool, best, count, last] = await Promise.all([
    symbolStates(env),
    getSetting<Record<string, StepRecord>>(env, STEPS_KEY),
    getSetting<Unlock>(env, UNLOCK_KEY),
    loadPool(env),
    env.DB.prepare(
      "SELECT score, answered, correct, max_combo, ms, at FROM runs WHERE user_id = ? AND mode = 'zhuyin-sprint' ORDER BY score DESC, at DESC LIMIT 1",
    )
      .bind(env.uid)
      .first<{ score: number; answered: number; correct: number; max_combo: number; ms: number; at: number }>(),
    env.DB.prepare("SELECT count(*) n FROM runs WHERE user_id = ? AND mode = 'zhuyin-sprint'").bind(env.uid).first<{ n: number }>(),
    env.DB.prepare(
      "SELECT score, answered, correct, at FROM runs WHERE user_id = ? AND mode = 'zhuyin-sprint' ORDER BY at DESC, id DESC LIMIT 1",
    )
      .bind(env.uid)
      .first<{ score: number; answered: number; correct: number; at: number }>(),
  ]);
  const face = (w: PoolWord) => ({ t: w.t, p: w.p, z: w.z, g: w.g });
  const singles = pool.filter(single);
  const neutral = pool.find((w) => w.syls.length === 2 && parse(w.syls[1]!.z).tone === 5);
  return c.json({
    symbols,
    steps: steps ?? {},
    unlocked: !!unlock,
    sprint: { ...ZHUYIN_SPRINT, runs: count?.n ?? 0, best: best ?? null, last: last ?? null },
    tones: ZHUYIN_TONES.map((t) => {
      // Not 一 for the first tone: the character, its zhuyin ㄧ and "no mark" would be three dashes in a row.
      const w = t.tone === 5 ? neutral : singles.find((x) => parse(x.z).tone === t.tone && !!parse(x.z).initial);
      return { ...t, example: w ? face(w) : null };
    }),
    rules: RULES.map((r) => ({
      id: r.id,
      title: r.title,
      text: r.text,
      examples: ruleExamples(r, pool, 3).map((e) => ({ ...face(e.w), syl: e.w.syls[e.i]! })),
    })),
  });
});

// Cheap check for a new device: has the sprint been passed?
zhuyin.get("/unlock", async (c) => c.json({ unlocked: !!(await getSetting<Unlock>(ue(c), UNLOCK_KEY)) }));

const STEP_TITLE: Record<string, string> = {
  tones: "Tone marks",
  rules: "Spelling rules",
  words: "Read words",
  keys: "Find the keys",
  type: "Type words",
  mix: "Symbol review",
};

zhuyin.get("/drill/:step", async (c) => {
  const step = c.req.param("step");
  const seed = randomSeed();
  const env = ue(c);
  const pool = await loadPool(env);
  let title = STEP_TITLE[step] ?? "";
  let exercises: Exercise[] = [];
  const g = /^g(\d+)$/.exec(step);
  if (g) {
    const group = ZHUYIN_GROUPS.find((x) => x.n === Number(g[1]));
    if (!group) return c.json({ error: "no such group" }, 404);
    title = group.title;
    exercises = groupDrill(group.n, pool, seed);
  } else if (step === "tones") exercises = toneDrill(pool, seed);
  else if (step === "rules") exercises = ruleDrill(pool, seed);
  else if (step === "words") exercises = wordDrill(pool, seed);
  else if (step === "keys") exercises = keysDrill(pool, seed);
  else if (step === "type") exercises = typeDrill(pool, seed);
  else if (step === "mix") {
    // Due first, then still learning, then the least recently met — ten at most.
    const states = await symbolStates(env);
    const seen = states.filter((s) => s.seen);
    const ranked = [...seen.filter((s) => s.due), ...seen.filter((s) => !s.due && s.state !== 2), ...shuffle(seen.filter((s) => !s.due && s.state === 2), seed)];
    exercises = mixDrill(ranked.slice(0, 10).map((s) => s.s), seed);
  } else return c.json({ error: "no such step" }, 404);
  if (exercises.length === 0) return c.json({ empty: true });
  return c.json({ step, pack: Pack.parse(drillPack(`ㄅㄆㄇ · ${title}`, exercises)) });
});

// A finished run of a step (the Player has already posted each answer).
zhuyin.post("/step", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { step?: string; total?: number; correct?: number } | null;
  const step = body?.step ?? "";
  const known = /^g([1-9]|10)$/.test(step) || (ZHUYIN_EXTRA_STEPS as readonly string[]).includes(step);
  const total = Number(body?.total);
  const correct = Number(body?.correct);
  if (!known || !Number.isFinite(total) || !Number.isFinite(correct) || total <= 0 || correct < 0 || correct > total) {
    return c.json({ error: "step, total and correct required" }, 400);
  }
  const env = ue(c);
  const steps = (await getSetting<Record<string, StepRecord>>(env, STEPS_KEY)) ?? {};
  const prev = steps[step];
  const share = correct / total;
  steps[step] = { runs: (prev?.runs ?? 0) + 1, best: Math.max(prev?.best ?? 0, share), at: Math.floor(Date.now() / 1000) };
  await setSetting(env, STEPS_KEY, steps);
  return c.json({ ok: true, passed: share >= ZHUYIN_STEP_PASS, record: steps[step] });
});

zhuyin.get("/sprint", async (c) => {
  const pool = await loadPool(ue(c));
  const deck = sprintDeck(pool, randomSeed());
  if (deck.length === 0) return c.json({ empty: true });
  return c.json({ ...ZHUYIN_SPRINT, questions: Pack.parse(drillPack("ㄅㄆㄇ · Sprint", deck)).exercises });
});

type SprintAnswer = { id?: string; type?: string; itemIds?: number[]; correct?: boolean; ms?: number; syllables?: number };

// A finished sprint: every answer is graded by speed, the run is saved, and a
// pass unlocks zhuyin-only readings (stored, so every device picks it up).
zhuyin.post("/sprint", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { ms?: number; maxCombo?: number; answers?: SprintAnswer[] } | null;
  const env = ue(c);
  const answers = (Array.isArray(body?.answers) ? body!.answers : []).slice(0, 200);
  const ms = Math.max(0, Math.min(Number(body?.ms) || 0, 10 * 60_000));
  const attempts: AttemptInput[] = answers
    .filter((a) => typeof a.correct === "boolean" && (a.type === "pick" || a.type === "zhuyin_type"))
    .map((a) => ({
      exerciseId: String(a.id ?? ""),
      exerciseType: a.type!,
      itemIds: (a.itemIds ?? []).filter((n) => Number.isInteger(n) && n >= ZHUYIN_ID_BASE && n <= LAST_ID),
      correct: a.correct!,
      grade: sprintGrade(a.type!, Number(a.ms) || 0, Number(a.syllables) || 1),
      detail: { sprint: true, ms: Math.round(Number(a.ms) || 0) },
    }));
  const correct = attempts.filter((a) => a.correct).length;
  const wrong = attempts.length - correct;
  const passed = sprintPassed(correct, wrong);

  const touched = [...new Set(attempts.flatMap((a) => a.itemIds))];
  const before = touched.length
    ? await env.DB.prepare(`SELECT count(*) n FROM mastery WHERE user_id = ? AND item_id IN (${touched.map(() => "?").join(",")})`)
        .bind(env.uid, ...touched)
        .first<{ n: number }>()
    : { n: 0 };
  const { milestones } = await recordAttempts(env, attempts, { seconds: ms / 1000 });
  await env.DB.prepare(
    "INSERT INTO runs (user_id, mode, ms, score, answered, correct, max_combo, new_items, detail) VALUES (?, 'zhuyin-sprint', ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      env.uid,
      Math.round(ms),
      correct,
      attempts.length,
      correct,
      Math.max(0, Math.round(Number(body?.maxCombo) || 0)),
      touched.length - (before?.n ?? 0),
      JSON.stringify({ wrong, passed, typed: attempts.filter((a) => a.exerciseType === "zhuyin_type").length }),
    )
    .run();

  const had = await getSetting<Unlock>(env, UNLOCK_KEY);
  if (passed && !had) await setSetting(env, UNLOCK_KEY, { at: Math.floor(Date.now() / 1000), correct } satisfies Unlock);
  const best = await env.DB.prepare("SELECT max(score) n FROM runs WHERE user_id = ? AND mode = 'zhuyin-sprint'").bind(env.uid).first<{ n: number }>();
  return c.json({
    correct,
    wrong,
    answered: attempts.length,
    passed,
    unlocked: passed || !!had,
    newlyUnlocked: passed && !had,
    best: best?.n ?? correct,
    milestones,
  });
});
