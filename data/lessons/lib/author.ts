// The lesson authoring format. A lesson is one file,
// data/lessons/<track>/<nn>-<slug>.ts:
//
//   export default lesson(
//     { title: "比 — comparing", canDo: "Say one thing is more … than another." },
//     (l) => {
//       l.word("比");
//       l.pattern({ key: "tbcl-094", title: "A 比 B + adjective", explain: "…", examples: [["今天 比 昨天 熱 。", "Today is hotter than yesterday."]] });
//       l.cloze("今天 [比] 昨天 冷 。", "Today is colder than yesterday.", ["很", "是", "也"]);
//       l.toZh("今天 比 昨天 熱 。", "Today is hotter than yesterday.", ["很", "是"]);
//     },
//   );
//
// Chinese is written as space-separated words. Readings, zhuyin, glosses and
// item ids come from the lexicon and the vetted glossary (lib/glossary.ts);
// exercise ids, option order, tile banks, `forms` on etymology cards and SRS
// attribution are generated. See data/lessons/README.md.
import { anyPinyinToZhuyin } from "../../../shared/pinyin";
import type { Exercise, Forms, Glyph, Pack, PickFace, Sentence, Token } from "../../../shared/schemas";
import { type Ctx, entryOf, idsOf, isHan, type Problem, resolve, splitWords, tokenize } from "./context";

export type Track = "foundations" | "grammar" | "life" | "games";
export const TRACKS: readonly Track[] = ["foundations", "grammar", "life", "games"];

export type LessonMeta = {
  title: string;
  /** One line: what he can do after the lesson. Shown on the path. */
  canDo: string;
  /** Unit on the track (default 1). */
  unit?: number;
  /** Vocabulary budget: sentences stay at or below this TBCL level, plus the lesson's own new words (default 1). */
  level?: number;
  /** Words above the budget that he is taken to know already (place names he lives among, say). Keep it short. */
  assumes?: string[];
};
export type LessonDef = { meta: LessonMeta; body: (l: LessonBuilder) => void };
export const lesson = (meta: LessonMeta, body: (l: LessonBuilder) => void): LessonDef => ({ meta, body });

export type Where = { track: Track; ord: number; slug: string };

export type BuiltLesson = {
  slug: string; // "<track>/<name>" — the lesson's identity; its pack id is locked to it
  track: Track;
  unit: number;
  ord: number;
  title: string;
  focus: string;
  grammar: string[];
  level: number;
  assumes: string[];
  pack: Pack;
  /** Simplified forms shown on purpose, as "the form you already know". */
  simplifiedShown: string[];
  /** Chinese carried by plain-text faces and spoken prompts, per exercise id, so the lint can read it. */
  texts: Record<string, Token[]>;
  /** Problems found while building (unvetted glosses, unconfirmed readings, bad syntax). */
  problems: Array<Problem & { at: string }>;
};

// ----- pick faces -----

export type FaceSpec =
  | string // Chinese → the word with its reading; anything else → a plain label
  | { face: "glyph"; c: string; form: Glyph["form"]; n: number; sub?: string }
  | { face: "simp"; c: string }
  | { face: "zh"; zh: string; sub?: string }
  | { face: "word"; w: string; hideReading: boolean; sub?: string }
  | { face: "text"; text: string; sub?: string };

/** An attested ancient form of a character (variant n). */
export const oracle = (c: string, n = 0, sub?: string): FaceSpec => ({ face: "glyph", c, form: "oracle", n, sub });
export const bronze = (c: string, n = 0, sub?: string): FaceSpec => ({ face: "glyph", c, form: "bronze", n, sub });
export const seal = (c: string, n = 0, sub?: string): FaceSpec => ({ face: "glyph", c, form: "seal", n, sub });
/** The modern character, drawn large. */
export const big = (c: string, sub?: string): FaceSpec => ({ face: "glyph", c, form: "modern", n: 0, sub });
/** A simplified character or word (地铁), shown as "the form you already know". The only way simplified gets into a lesson. */
export const simp = (c: string): FaceSpec => ({ face: "simp", c });
/** A whole sentence as one option (authoring syntax; shown without readings). */
export const zh = (sentence: string, sub?: string): FaceSpec => ({ face: "zh", zh: sentence, sub });
/** A word without its reading (when the reading would give the answer away). */
export const bare = (w: string, sub?: string): FaceSpec => ({ face: "word", w, hideReading: true, sub });
/** A plain label with a caption. */
export const label = (text: string, sub?: string): FaceSpec => ({ face: "text", text, sub });

const PUNCT = /^[\p{P}\p{S}\s]+$/u;
const fnv = (s: string): number => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return h;
};
/** Deterministic shuffle: the same lesson and exercise always give the same order. */
export function shuffled<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let h = fnv(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}
const fullForms = (f: Partial<Forms> | undefined): Forms => ({
  oracle: f?.oracle ?? 0,
  bronze: f?.bronze ?? 0,
  seal: f?.seal ?? 0,
  clerical: f?.clerical ?? 0,
});
const text = (tokens: Token[]): string => tokens.map((t) => t.t).join("");
/** The first of `need` that `have` cannot supply (each tile used once), or undefined. */
function containsAll(have: string[], need: string[]): string | undefined {
  const left = [...have];
  for (const n of need) {
    const i = left.indexOf(n);
    if (i < 0) return n;
    left.splice(i, 1);
  }
  return undefined;
}
/** English sentence → answer tiles: words, with sentence punctuation dropped. */
export const englishTiles = (en: string): string[] =>
  en.replace(/[.,!?;:“”"()]/g, " ").split(/\s+/).filter(Boolean);

const PREFIX: Record<Exercise["type"], string> = {
  sound_card: "word", etym_card: "etym", radical_card: "radical", pattern_card: "pattern",
  pick: "pick", cloze: "cloze", translate_to_en: "en", translate_to_zh: "zh", listen_tiles: "listen",
  listen_choice: "hear", match_pairs: "match", choice_gloss: "means", choice_word: "which",
  build_char: "build", write_char: "write", zhuyin_type: "type", speak: "speak",
};

export class LessonBuilder {
  readonly exercises: Exercise[] = [];
  readonly problems: Array<Problem & { at: string }> = [];
  readonly texts: Record<string, Token[]> = {};
  readonly grammar: string[] = [];
  readonly simplifiedShown = new Set<string>();
  private counts = new Map<string, number>();
  private pending: Problem[] = [];
  private patternId: number | undefined;

  constructor(
    private ctx: Ctx,
    private slug: string,
  ) {}

  // ----- plumbing -----

  private id(type: Exercise["type"]): string {
    const n = (this.counts.get(type) ?? 0) + 1;
    this.counts.set(type, n);
    return `${PREFIX[type]}-${n}`;
  }
  /**
   * The match renderer orders its right column with `shuffleSeeded(keys, exercise.id)`
   * (web/src/components/exercises/common.tsx — the same algorithm as `shuffled`), and some ids
   * leave pairs sitting side by side. Take the first id variant that moves every pair.
   */
  private matchId(pairs: number): string {
    const base = this.id("match_pairs");
    const keys = [...Array(pairs).keys()];
    let best = base;
    let bestFixed = Infinity;
    for (const suffix of ["", "a", "b", "c", "d", "e", "f", "g", "h"]) {
      const fixed = shuffled(keys, base + suffix).filter((k, i) => k === i).length;
      if (fixed < bestFixed) [best, bestFixed] = [base + suffix, fixed];
      if (!fixed) break;
    }
    return best;
  }
  private push(ex: Exercise): void {
    for (const p of this.pending) this.problems.push({ ...p, at: ex.id });
    this.pending = [];
    this.exercises.push(ex);
  }
  private fail(message: string, rule: Problem["rule"] = "syntax"): void {
    this.pending.push({ rule, message });
  }
  private tok(w: string): Token {
    return resolve(this.ctx, w, this.pending);
  }
  private toks(s: string): Token[] {
    return tokenize(this.ctx, s, this.pending);
  }
  private sentence(s: string, en: string, opts: { tiles?: boolean } = {}): Sentence {
    const tokens = this.toks(s);
    return { tokens: opts.tiles ? tokens.filter((t) => !PUNCT.test(t.t)) : tokens, en };
  }
  private mix<T>(items: T[], id: string): T[] {
    return shuffled(items, `${this.slug}#${id}`);
  }
  /** Ids an exercise trains: its words, plus the grammar point being practised. */
  private ids(tokens: Token[], withPattern = true): number[] {
    const ids = idsOf(this.ctx, tokens);
    return withPattern && this.patternId ? [...ids, this.patternId] : ids;
  }
  private charId(c: string): number[] {
    const id = this.ctx.itemId("char", c) ?? entryOf(this.ctx, c)?.id;
    return id ? [id] : [];
  }
  private face(spec: FaceSpec, exId: string): PickFace {
    if (typeof spec === "string") return isHan(spec) ? { token: this.tok(spec) } : { text: spec };
    const sub = "sub" in spec && spec.sub ? { sub: spec.sub } : {};
    switch (spec.face) {
      case "glyph":
        return { glyph: { c: spec.c, form: spec.form, n: spec.n }, ...sub };
      case "simp":
        for (const c of spec.c) this.simplifiedShown.add(c);
        // A whole word (地铁) is text; a single character is drawn large.
        if ([...spec.c].length > 1) return { text: spec.c, sub: "simplified — the form you know" };
        return { glyph: { c: spec.c, form: "modern", n: 0 }, sub: "simplified — the form you know" };
      case "zh": {
        const tokens = this.toks(spec.zh);
        (this.texts[exId] ??= []).push(...tokens);
        return { text: text(tokens), ...sub };
      }
      case "word":
        return { token: this.tok(spec.w), hideReading: spec.hideReading, ...sub };
      case "text":
        return { text: spec.text, ...sub };
    }
  }

  // ----- teaching cards -----

  /**
   * Introduce a new word: how it sounds and what it means, before anything tests it.
   * `meanings` overrides a character's meaning on the card where the glossary's sense would mislead
   * (子 in 原子筆 is "particle", not the noun ending).
   */
  word(w: string, note?: string, meanings: Record<string, string> = {}): void {
    const id = this.id("sound_card");
    const word = this.tok(w);
    const chars = [...word.t].filter(isHan);
    const syls = (word.p ?? "").split(/\s+/).filter(Boolean);
    const parts: Token[] =
      chars.length > 1 && syls.length === chars.length
        ? chars.map((c, i) => {
            const p = syls[i]!.toLowerCase();
            const g = meanings[c] ?? this.ctx.glossary.get(c)?.g;
            return { t: c, p, z: anyPinyinToZhuyin(p) ?? undefined, ...(g ? { g } : {}) };
          })
        : [];
    // Unattributed on purpose: meeting a sound is exposure, not a review pass.
    this.push({ id, itemIds: [], type: "sound_card", word, chars: parts, ...(note ? { note } : {}) });
  }

  /** A Kangxi radical: meaning, variants and strokes from the seed; how to spot it and example characters from you. */
  radical(r: string, o: { note: string; examples: Array<string | [char: string, as: string]>; as?: string; position?: string }): void {
    const id = this.id("radical_card");
    const info = this.ctx.radicals.get(r);
    if (!info) this.fail(`${r} is not one of the 214 radicals`);
    const itemId = this.ctx.itemId("radical", r);
    // The radical's simplified shape may be named in the note ("讠, as you know it").
    for (const v of [r, ...(info?.variants ?? [])]) for (const c of this.ctx.charInfo[v]?.simp ?? "") this.simplifiedShown.add(c);
    this.push({
      id,
      itemIds: itemId ? [itemId] : [],
      type: "radical_card",
      radical: r,
      n: info?.n ?? 1,
      variants: info?.variants ?? [],
      meaning: info?.meaning ?? "",
      ...(info?.pinyin ? { p: info.pinyin, z: info.zhuyin ?? anyPinyinToZhuyin(info.pinyin) ?? undefined } : {}),
      ...(info?.strokes ? { strokes: info.strokes } : {}),
      ...(o.position ? { position: o.position } : {}),
      note: o.note,
      forms: fullForms(this.ctx.charInfo[r]?.etym?.forms),
      examples: o.examples.map((e) => {
        const [c, as] = typeof e === "string" ? [e, o.as] : e;
        return { char: this.tok(c), ...(as ? { as } : {}) };
      }),
    });
  }

  /**
   * Why a character looks the way it does. Type, parts, ancient forms and the
   * simplified form come from the seed; you write the story and say whether it
   * is the attested origin or a mnemonic.
   *   parts — gloss per component ("青": "qīng — lends the sound")
   *   shown — draw a component as another character (a rare origin glyph the phone has no font for)
   */
  etym(
    c: string,
    o: { story: string; kind: "attested" | "mnemonic"; meaning?: string; parts?: Record<string, string>; shown?: Record<string, string> },
  ): void {
    const id = this.id("etym_card");
    const info = this.ctx.charInfo[c];
    if (!info) this.fail(`${c} has no etymology in the seed (data/seed/char-info.json)`);
    const token = this.tok(c);
    const components = (info?.parts ?? [])
      .filter((p) => p.c !== "◎")
      .map((p) => {
        const gloss = o.parts?.[p.c] ?? this.ctx.glossary.get(p.c)?.g;
        if (!gloss) this.fail(`${c}: say what the part ${p.c} is — parts: { "${p.c}": "…" }`, "gloss");
        return { c: o.shown?.[p.c] ?? p.c, role: p.role, gloss: gloss ?? "" };
      });
    if (info?.simp) for (const s of info.simp) this.simplifiedShown.add(s);
    this.push({
      id,
      itemIds: this.charId(c),
      type: "etym_card",
      char: c,
      meaning: o.meaning ?? token.g ?? "",
      components,
      story: o.story,
      storyKind: o.kind,
      ...(token.p ? { p: token.p } : {}),
      ...(token.z ? { z: token.z } : {}),
      ...(info?.etym?.type ? { etymType: info.etym.type } : {}),
      forms: fullForms(info?.etym?.forms),
      ...(info?.simp && info.simp !== c ? { simp: info.simp } : {}),
    });
  }

  /** A grammar pattern. `key` is the TBCL grammar point it teaches; the graded exercises after it train that point. */
  pattern(o: { key?: string; title: string; explain: string; examples: Array<[zh: string, en: string]> }): void {
    const id = this.id("pattern_card");
    let itemIds: number[] = [];
    if (o.key) {
      const pid = this.ctx.itemId("pattern", o.key);
      if (!pid) this.fail(`${o.key} is not a grammar point in the seed`);
      else {
        itemIds = [pid];
        this.patternId = pid;
        if (!this.grammar.includes(o.key)) this.grammar.push(o.key);
      }
    }
    this.push({
      id,
      itemIds,
      type: "pattern_card",
      title: o.title,
      explanation: o.explain,
      examples: o.examples.map(([s, en]) => this.sentence(s, en)),
    });
  }

  /** A short exchange (up to four lines), each line labelled with who says it. */
  dialogue(title: string, lines: Array<[who: string, zh: string, en: string]>, explain = ""): void {
    const id = this.id("pattern_card");
    this.push({
      id,
      itemIds: [],
      type: "pattern_card",
      title,
      explanation: explain,
      examples: lines.map(([who, s, en]) => this.sentence(s, `${who}: ${en}`)),
    });
  }

  // ----- recognition -----

  /**
   * Multiple choice. The right answer first, then the wrong ones; the order shown is shuffled.
   *   stem — what is asked about · say — Chinese spoken when shown · tests — words it trains
   *   (default: the right answer, or the current grammar point)
   */
  pick(
    prompt: string,
    right: FaceSpec,
    wrong: FaceSpec[],
    o: { stem?: FaceSpec; say?: string; explain?: string; grid?: boolean; tests?: string[] } = {},
  ): void {
    const id = this.id("pick");
    const answerFace = this.face(right, id);
    const faces = [answerFace, ...wrong.map((w) => this.face(w, id))];
    const order = this.mix(faces.map((_, i) => i), id);
    const stem = o.stem ? this.face(o.stem, id) : undefined;
    let say: string | undefined;
    if (o.say) {
      const tokens = this.toks(o.say);
      (this.texts[id] ??= []).push(...tokens);
      say = text(tokens);
    }
    let itemIds: number[];
    if (o.tests) itemIds = this.ids(o.tests.map((w) => this.tok(w)));
    else if (answerFace.token) itemIds = this.ids([answerFace.token]);
    else if (answerFace.glyph && !this.simplifiedShown.has(answerFace.glyph.c)) itemIds = this.charId(answerFace.glyph.c);
    else itemIds = this.patternId ? [this.patternId] : [];
    this.push({
      id,
      itemIds,
      type: "pick",
      prompt,
      ...(stem ? { stem } : {}),
      ...(say ? { say } : {}),
      options: order.map((i) => faces[i]!),
      answer: order.indexOf(0),
      ...(o.explain ? { explain: o.explain } : {}),
      layout: o.grid ? "grid" : "list",
    });
  }

  /** Hear Chinese, pick what it means. The right meaning is `en`; `wrong` are the other options. */
  hear(s: string, en: string, wrong: string[], prompt = "What did you hear?"): void {
    const id = this.id("listen_choice");
    const tokens = this.toks(s);
    this.texts[id] = tokens;
    this.push({
      id,
      itemIds: this.ids(tokens),
      type: "listen_choice",
      prompt,
      text: text(tokens),
      reveal: `${text(tokens)} — ${en}`,
      options: this.mix([en, ...wrong], id),
      answer: en,
    });
  }

  /** What does this word mean? Wrong meanings in `wrong`; the right one is its gloss (or `right`). */
  means(w: string, wrong: string[], right?: string): void {
    const id = this.id("choice_gloss");
    const word = this.tok(w);
    const answer = right ?? word.g ?? "";
    this.push({ id, itemIds: this.ids([word], false), type: "choice_gloss", word, options: this.mix([answer, ...wrong], id), answer });
  }

  /** Which word means this? `w` is right, `wrong` are the other words. */
  which(w: string, wrong: string[], gloss?: string): void {
    const id = this.id("choice_word");
    const word = this.tok(w);
    const options = this.mix([word, ...wrong.map((x) => this.tok(x))], id);
    this.push({ id, itemIds: this.ids([word], false), type: "choice_word", gloss: gloss ?? word.g ?? "", options, answer: word.t });
  }

  /** Match words to meanings (3–6). A pair is a word (its gloss is used) or [word, meaning]. */
  match(pairs: Array<string | [w: string, en: string]>): void {
    const id = this.matchId(pairs.length);
    const built = pairs.map((p) => {
      const [w, en] = typeof p === "string" ? [p, undefined] : p;
      const token = this.tok(w);
      return { zh: token, en: en ?? token.g ?? "" };
    });
    this.push({ id, itemIds: this.ids(built.map((p) => p.zh), false), type: "match_pairs", pairs: built });
  }

  /** Fill the blank: put the missing word in [brackets]; `wrong` are the other options. */
  cloze(s: string, en: string, wrong: string[]): void {
    const id = this.id("cloze");
    const raws = splitWords(s);
    const marked = raws.map((r, i) => (/^\[.+\]$/.test(r) ? i : -1)).filter((i) => i >= 0);
    if (marked.length !== 1) this.fail(`cloze needs exactly one [blank]: ${s}`);
    const blankIndex = marked[0] ?? 0;
    const tokens = this.toks(raws.map((r) => r.replace(/^\[(.+)\]$/, "$1")).join(" "));
    const answer = tokens[blankIndex]!;
    this.push({
      id,
      itemIds: this.ids([answer]),
      type: "cloze",
      sentence: { tokens, en },
      blankIndex,
      options: this.mix([answer, ...wrong.map((w) => this.tok(w))], id),
      answer: answer.t,
    });
  }

  // ----- production -----

  /** Read Chinese, assemble the English. `extra` are distractor tiles; `en` is the answer, word for word. */
  toEn(s: string, en: string, extra: string[]): void {
    const id = this.id("translate_to_en");
    const sentence = this.sentence(s, en);
    const answer = englishTiles(en);
    this.push({ id, itemIds: this.ids(sentence.tokens), type: "translate_to_en", sentence, bank: this.mix([...answer, ...extra], id), answer });
  }

  /**
   * Read English, assemble the Chinese from tiles. `extra` are distractor words.
   * `accept` lists other natural orders of the same tiles that are also right, in authoring
   * syntax (「珍珠奶茶 大杯」 for 「大杯 珍珠奶茶」). An optional 的 and a moved time word are
   * accepted without listing them (shared/answers.ts).
   */
  toZh(s: string, en: string, extra: string[], o: { accept?: string[] } = {}): void {
    const id = this.id("translate_to_zh");
    const sentence = this.sentence(s, en, { tiles: true });
    const bank = this.mix([...sentence.tokens, ...extra.map((w) => this.tok(w))], id);
    const accept = (o.accept ?? []).map((a) => {
      const tiles = this.toks(a).filter((t) => !PUNCT.test(t.t));
      const missing = containsAll(bank.map((t) => t.t), tiles.map((t) => t.t));
      if (missing) this.fail(`accept 「${a}」 cannot be built from the tiles: ${missing} is missing`, "bank");
      return text(tiles);
    });
    this.push({ id, itemIds: this.ids(sentence.tokens), type: "translate_to_zh", sentence, bank, ...(accept.length ? { accept } : {}) });
  }

  /** Hear Chinese, assemble what was said from tiles. */
  listen(s: string, en: string, extra: string[]): void {
    const id = this.id("listen_tiles");
    const sentence = this.sentence(s, en, { tiles: true });
    const bank = this.mix([...sentence.tokens, ...extra.map((w) => this.tok(w))], id);
    this.push({ id, itemIds: this.ids(sentence.tokens), type: "listen_tiles", sentence, bank });
  }

  /** Assemble a character from its parts (taken from the seed, in writing order). `extra` are distractor parts. */
  build(c: string, clue: string, extra: string[]): void {
    const id = this.id("build_char");
    const info = this.ctx.charInfo[c];
    const parts = (info?.parts ?? []).filter((p) => p.c !== "◎").map((p) => ({ c: p.c, role: p.role }));
    if (parts.length < 2) this.fail(`${c} has fewer than two parts in the seed — it cannot be a build exercise`);
    this.push({
      id,
      itemIds: this.charId(c),
      type: "build_char",
      level: "char",
      target: this.tok(c),
      clue,
      parts,
      bank: this.mix([...parts.map((p) => p.c), ...extra], id),
    });
  }

  /** Assemble a word from its characters. */
  buildWord(w: string, clue: string, extra: string[]): void {
    const id = this.id("build_char");
    const target = this.tok(w);
    const parts = [...w].map((c) => ({ c }));
    this.push({ id, itemIds: this.ids([target], false), type: "build_char", level: "word", target, clue, parts, bank: this.mix([...parts.map((p) => p.c), ...extra], id) });
  }

  /** Write a character stroke by stroke. */
  write(c: string): void {
    const id = this.id("write_char");
    const t = this.tok(c);
    this.push({ id, itemIds: this.charId(c), type: "write_char", char: c, ...(t.p ? { p: t.p } : {}), ...(t.z ? { z: t.z } : {}), ...(t.g ? { gloss: t.g } : {}) });
  }
}

/** Run a lesson file's body against the lexicon. Nothing is checked here beyond what building needs: see lint.ts. */
export function buildLesson(def: LessonDef, where: Where, ctx: Ctx): BuiltLesson {
  const l = new LessonBuilder(ctx, where.slug);
  def.body(l);
  const problems = [...l.problems];
  const assumes = def.meta.assumes ?? [];
  return {
    slug: where.slug,
    track: where.track,
    unit: def.meta.unit ?? 1,
    ord: where.ord,
    title: def.meta.title,
    focus: def.meta.canDo,
    grammar: l.grammar,
    level: def.meta.level ?? 1,
    assumes,
    pack: { version: 1, kind: "lesson", title: def.meta.title, topic: where.slug, exercises: l.exercises },
    simplifiedShown: [...l.simplifiedShown],
    texts: l.texts,
    problems,
  };
}
