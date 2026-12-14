// The lesson lint: what every authored lesson must satisfy before it is
// stored. One rule per quality requirement, each with its own code so the
// tests can show a failing fixture for it. Pure: takes a built lesson, returns
// the issues found.
import { aboveLevel } from "../../../scripts/authoring";
import { type Exercise, Pack, type PickFace, type Token } from "../../../shared/schemas";
import type { BuiltLesson } from "./author";
import { type Ctx, isHan, levelOf } from "./context";

export const MAX_NEW_WORDS = 8;
export const MIN_EXERCISES = 12;
export const MAX_EXERCISES = 22;
export const MAX_FOCUS_CHARS = 100;

export type Rule =
  | "schema" // the pack parses against shared/schemas Pack; exercise ids are unique
  | "reading" // every Han token has pinyin and zhuyin
  | "gloss" // every Han token shown has a vetted gloss
  | "syntax" // authoring syntax errors found while building
  | "bank" // tile banks contain the answer
  | "cloze" // the blank's word is among the options
  | "choice" // multiple-choice answers are among the (distinct) options
  | "simplified" // no simplified-only characters, except forms shown on purpose
  | "new-words" // at most MAX_NEW_WORDS new words
  | "order" // a new word is introduced before it is used
  | "level" // other vocabulary stays inside the lesson's level budget
  | "unused" // every new word is practised after it is introduced
  | "glyph" // ancient forms shown are attested images
  | "focus" // one line saying what he can do after the lesson
  | "length" // MIN_EXERCISES–MAX_EXERCISES exercises
  | "ramp" // recognition first, production last
  | "attribution" // graded exercises train at least one item
  | "punct"; // Chinese sentences use full-width punctuation
export type Issue = { rule: Rule; at: string; message: string };

const CARDS = new Set<Exercise["type"]>(["sound_card", "etym_card", "radical_card", "pattern_card"]);
const PRODUCTION = new Set<Exercise["type"]>(["translate_to_zh", "listen_tiles", "build_char", "write_char", "zhuyin_type"]);
const HALF_WIDTH = /^[,.?!;:]+$/;

type View = {
  /** Words this card introduces. */
  intro: string[];
  /** Chinese put in front of him that he is expected to read: must be in budget or introduced. */
  shown: Token[];
  /** What the exercise makes him recall (for "is every new word practised?"). */
  tested: string;
  /** Every token, for the reading check. */
  all: Token[];
};

function faceTokens(f: PickFace | undefined): Token[] {
  return f?.token ? [f.token] : [];
}

function view(ex: Exercise, texts: Token[]): View {
  const join = (ts: Token[]) => ts.map((t) => t.t).join(" ");
  switch (ex.type) {
    case "sound_card":
      return { intro: [ex.word.t], shown: [], tested: "", all: [ex.word, ...ex.chars] };
    case "etym_card":
      return { intro: [ex.char], shown: [], tested: "", all: [{ t: ex.char, p: ex.p, z: ex.z }] };
    case "radical_card":
      return { intro: [ex.radical], shown: [], tested: "", all: [{ t: ex.radical, p: ex.p, z: ex.z }, ...ex.examples.map((e) => e.char)] };
    case "pattern_card": {
      const ts = ex.examples.flatMap((s) => s.tokens);
      return { intro: [], shown: ts, tested: "", all: ts };
    }
    case "translate_to_en":
    case "speak":
      return { intro: [], shown: ex.sentence.tokens, tested: join(ex.sentence.tokens), all: ex.sentence.tokens };
    case "translate_to_zh":
    case "listen_tiles": {
      const ts = [...ex.sentence.tokens, ...ex.bank];
      return { intro: [], shown: ts, tested: join(ex.sentence.tokens), all: ts };
    }
    case "cloze": {
      const ts = [...ex.sentence.tokens, ...ex.options];
      return { intro: [], shown: ts, tested: join(ex.sentence.tokens), all: ts };
    }
    case "match_pairs": {
      const ts = ex.pairs.map((p) => p.zh);
      return { intro: [], shown: ts, tested: join(ts), all: ts };
    }
    case "choice_gloss":
      return { intro: [], shown: [ex.word], tested: ex.word.t, all: [ex.word] };
    case "choice_word":
      return { intro: [], shown: ex.options, tested: ex.answer, all: ex.options };
    case "pick": {
      const ts = [...faceTokens(ex.stem), ...ex.options.flatMap(faceTokens), ...texts];
      const glyphs = [ex.stem, ...ex.options].map((f) => f?.glyph?.c ?? "").join(" ");
      return { intro: [], shown: ts, tested: `${join(ts)} ${glyphs}`, all: ts };
    }
    case "listen_choice":
      return { intro: [], shown: texts, tested: join(texts), all: texts };
    case "build_char":
      return { intro: [], shown: [ex.target], tested: ex.target.t, all: [ex.target] };
    case "write_char":
      return { intro: [], shown: [], tested: ex.char, all: [{ t: ex.char, p: ex.p, z: ex.z }] };
    case "zhuyin_type":
      return { intro: [], shown: [ex.word], tested: ex.word.t, all: [ex.word] };
  }
}

const containsAll = (bank: string[], need: string[]): string | null => {
  const left = [...bank];
  for (const n of need) {
    const i = left.indexOf(n);
    if (i < 0) return n;
    left.splice(i, 1);
  }
  return null;
};
const distinct = (xs: string[]): boolean => new Set(xs).size === xs.length;

/** Keys whose strings are Chinese he reads or builds: simplified is never allowed there. */
const STRICT = new Set(["t", "char", "radical", "say", "variants", "answer", "bank"]);
/** Keys that are not text. */
const SKIP = new Set(["id", "type", "p", "z", "simp", "form", "layout", "storyKind", "etymType", "role", "level"]);

function simplifiedIn(ex: Exercise, ctx: Ctx, shownOnPurpose: Set<string>): string[] {
  const bad = new Set<string>();
  const scan = (node: unknown, key: string): void => {
    if (typeof node === "string") {
      const strict = STRICT.has(key) || (ex.type === "listen_choice" && key === "text");
      for (const c of node) if (ctx.simplifiedOnly.has(c) && (strict || !shownOnPurpose.has(c))) bad.add(c);
    } else if (Array.isArray(node)) {
      for (const n of node) scan(n, key);
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) if (!SKIP.has(k)) scan(v, k);
    }
  };
  scan(ex, "");
  return [...bad];
}

/**
 * Check one built lesson. `prior` is the set of words introduced by earlier
 * lessons on the same track: they count as known.
 */
export function lintLesson(lesson: BuiltLesson, ctx: Ctx, prior: Iterable<string> = []): Issue[] {
  const issues: Issue[] = [];
  // The same fault in ten exercises is one thing to fix: report it where it first shows.
  const said = new Set<string>();
  const unvetted = new Set<string>();
  const add = (rule: Rule, at: string, message: string) => {
    if (said.has(`${rule}|${message}`)) return;
    said.add(`${rule}|${message}`);
    issues.push({ rule, at, message });
  };
  for (const p of lesson.problems) {
    add(p.rule, p.at, p.message);
    if (p.rule === "gloss") unvetted.add(p.message.split(" ")[0]!);
  }

  const parsed = Pack.safeParse(lesson.pack);
  if (!parsed.success) {
    for (const i of parsed.error.issues.slice(0, 8)) add("schema", i.path.slice(0, 2).join("."), `${i.path.join(".")}: ${i.message}`);
    return issues; // nothing below can be trusted on a pack that does not parse
  }
  const exercises = lesson.pack.exercises;
  if (!distinct(exercises.map((e) => e.id))) add("schema", "pack", "two exercises share an id");

  if (!lesson.title.trim()) add("focus", "meta", "the lesson has no title");
  const focus = lesson.focus.trim();
  if (!focus) add("focus", "meta", "say in one line what he can do after the lesson (canDo)");
  else if (focus.includes("\n") || focus.length > MAX_FOCUS_CHARS) add("focus", "meta", `canDo is one line of at most ${MAX_FOCUS_CHARS} characters (${focus.length})`);

  if (exercises.length < MIN_EXERCISES || exercises.length > MAX_EXERCISES) {
    add("length", "pack", `${exercises.length} exercises — a lesson has ${MIN_EXERCISES}–${MAX_EXERCISES}`);
  }

  const graded = exercises.filter((e) => !CARDS.has(e.type));
  if (graded[0] && PRODUCTION.has(graded[0].type)) add("ramp", graded[0].id, "the first graded exercise is production — start with recognition");
  const last = graded.at(-1);
  if (!last) add("ramp", "pack", "nothing is practised");
  else if (!PRODUCTION.has(last.type)) add("ramp", last.id, "the lesson ends on recognition — finish with production (tiles, build, write)");

  const views = exercises.map((ex) => view(ex, lesson.texts[ex.id] ?? []));
  const introducedAt = new Map<string, number>();
  views.forEach((v, i) => v.intro.forEach((w) => introducedAt.has(w) || introducedAt.set(w, i)));
  const known = new Set<string>([...prior, ...lesson.assumes]);
  const shownOnPurpose = new Set(lesson.simplifiedShown);

  const newWords = [...introducedAt.keys()];
  if (newWords.length > MAX_NEW_WORDS) {
    add("new-words", "pack", `${newWords.length} new words (${newWords.join(" ")}) — at most ${MAX_NEW_WORDS} per lesson`);
  }

  exercises.forEach((ex, i) => {
    const v = views[i]!;
    for (const t of v.all) {
      if (isHan(t.t) && (!t.p || !t.z)) add("reading", ex.id, `${t.t} has no ${t.p ? "zhuyin" : "reading"}`);
    }
    for (const t of v.shown) {
      if (isHan(t.t) && !t.g && !unvetted.has(t.t)) add("gloss", ex.id, `${t.t} has no gloss`);
    }

    // Vocabulary: inside the budget, known from before, or introduced earlier in this lesson.
    const over = new Set(aboveLevel(ctx.lex, v.shown, lesson.level).filter((t) => levelOf(ctx, t) > lesson.level && !known.has(t)));
    for (const t of over) {
      const at = introducedAt.get(t);
      if (at === undefined) add("level", ex.id, `${t} is above level ${lesson.level} and the lesson never introduces it`);
      else if (at > i) add("order", ex.id, `${t} is used here but only introduced at ${exercises[at]!.id}`);
    }

    for (const c of simplifiedIn(ex, ctx, shownOnPurpose)) add("simplified", ex.id, `${c} is a simplified form — write the traditional character`);

    if (!CARDS.has(ex.type) && ex.itemIds.length === 0) add("attribution", ex.id, "trains no item — give it words or a grammar point");

    const sentences = "sentence" in ex ? [ex.sentence] : ex.type === "pattern_card" ? ex.examples : [];
    for (const s of sentences) {
      const half = s.tokens.find((t) => HALF_WIDTH.test(t.t));
      if (half) add("punct", ex.id, `“${half.t}” — use full-width punctuation in Chinese (，。？！)`);
    }

    switch (ex.type) {
      case "translate_to_zh":
      case "listen_tiles": {
        const missing = containsAll(ex.bank.map((t) => t.t), ex.sentence.tokens.map((t) => t.t));
        if (missing) add("bank", ex.id, `the tiles cannot build the answer: ${missing} is missing`);
        break;
      }
      case "translate_to_en": {
        const missing = containsAll(ex.bank, ex.answer);
        if (missing) add("bank", ex.id, `the tiles cannot build the answer: “${missing}” is missing`);
        break;
      }
      case "build_char": {
        const missing = containsAll(ex.bank, ex.parts.map((p) => p.c));
        if (missing) add("bank", ex.id, `the tiles cannot build ${ex.target.t}: ${missing} is missing`);
        break;
      }
      case "cloze": {
        const blank = ex.sentence.tokens[ex.blankIndex];
        if (!blank || blank.t !== ex.answer) add("cloze", ex.id, "the answer is not the word at the blank");
        if (!ex.options.some((o) => o.t === ex.answer)) add("cloze", ex.id, `the answer ${ex.answer} is not among the options`);
        if (!distinct(ex.options.map((o) => o.t))) add("cloze", ex.id, "two options are the same");
        break;
      }
      case "choice_gloss":
      case "listen_choice":
        if (!ex.options.includes(ex.answer)) add("choice", ex.id, `the answer “${ex.answer}” is not among the options`);
        if (!distinct(ex.options)) add("choice", ex.id, "two options are the same");
        break;
      case "choice_word":
        if (!ex.options.some((o) => o.t === ex.answer)) add("choice", ex.id, `the answer ${ex.answer} is not among the options`);
        if (!distinct(ex.options.map((o) => o.t))) add("choice", ex.id, "two options are the same");
        break;
      case "pick":
        if (ex.answer >= ex.options.length) add("choice", ex.id, "the answer index points past the options");
        if (!distinct(ex.options.map((o) => JSON.stringify(o)))) add("choice", ex.id, "two options are the same");
        break;
      default:
        break;
    }

    // Ancient forms are attested images or nothing.
    const attested = (c: string, form: string): number =>
      (ctx.charInfo[c]?.etym?.forms as Record<string, number> | undefined)?.[form] ?? 0;
    if (ex.type === "pick") {
      for (const f of [ex.stem, ...ex.options]) {
        const g = f?.glyph;
        if (g && g.form !== "modern" && g.n >= attested(g.c, g.form)) add("glyph", ex.id, `no attested ${g.form} form ${g.n} of ${g.c}`);
      }
    }
    if ((ex.type === "etym_card" || ex.type === "radical_card") && ex.forms) {
      const c = ex.type === "etym_card" ? ex.char : ex.radical;
      for (const [form, n] of Object.entries(ex.forms)) {
        if (n > attested(c, form)) add("glyph", ex.id, `${c} is given ${n} ${form} forms; ${attested(c, form)} are attested`);
      }
    }
  });

  // Every new word earns its card: something after it makes him recall it.
  for (const [w, at] of introducedAt) {
    if (exercises[at]!.type === "radical_card") continue; // a radical is practised through its characters
    const used = views.some((v, i) => i > at && !CARDS.has(exercises[i]!.type) && v.tested.includes(w));
    if (!used) add("unused", exercises[at]!.id, `${w} is introduced but never practised`);
  }
  return issues;
}

/** The words a lesson introduces, in order (what later lessons on the track may rely on). */
export function introducedBy(lesson: BuiltLesson): string[] {
  const out: string[] = [];
  for (const ex of lesson.pack.exercises) {
    for (const w of view(ex, []).intro) if (!out.includes(w)) out.push(w);
  }
  return out;
}
