// Compile the authored grammar points (data/grammar) into
// data/seed/grammar-notes.json — an object keyed by grammar key (tbcl-001 …)
// whose fields scripts/seed-sql.ts merges into each pattern item's `data`.
//
//   npx tsx scripts/build-grammar.ts                 lint, then write grammar-notes.json
//   npx tsx scripts/build-grammar.ts --check         lint only
//   npx tsx scripts/build-grammar.ts --sql <file>    also write UPDATE statements that patch the
//                                                    pattern rows of a local database (dev only)
//   npx tsx scripts/build-grammar.ts --vocab         list every word used, with reading and gloss
//
// No model or API is involved: the points are hand-written, and this script only
// looks words up in the seed lexicon, shuffles options with a fixed seed and checks.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PointSrc, PracticeSrc } from "../data/grammar/dsl";
import { POINTS } from "../data/grammar/index";
import { PROPER, WORDS } from "../data/grammar/words";
import { anyPinyinToZhuyin, normalizePinyin } from "../shared/pinyin";
import { Exercise, Sentence, type Token } from "../shared/schemas";
import { loadLexicon, tok, type Lexicon } from "./authoring";

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
export const NOTES_PATH = path.join(SEED, "grammar-notes.json");
/** The scope for now: TBCL levels 1 and 2, starred halves included. */
export const MAX_LEVEL = 2;
/** Vocabulary budget: words of TBCL level ≤ this, unless vetted in data/grammar/words.ts. */
export const WORD_LEVEL = 2;

const HAN = /[㐀-鿿]/;
const HAN_RUN = /([㐀-鿿]+)/;
const PUNCT = /^[。，、？！：；「」『』（）《》…—～,.?!:;()"'-]+$/;

export type Rich = Array<string | Token>;
export type GrammarNote = {
  title: string; // English title (the item's gloss keeps the official Chinese one)
  duo: "met" | "missed";
  structure: string;
  explanation: string;
  /** Structure and explanation again, with each Chinese word as a token that carries its reading. */
  rich: { structure: Rich; explanation: Rich };
  sentences: Sentence[];
  practice: Exercise[];
  /** Indices into `practice` of the quick items the diagnostic asks, in order. */
  probes: number[];
};
type Official = { key: string; n: number; title: string; level: number; star: boolean };

const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
export const keyOf = (n: number): string => `tbcl-${String(n).padStart(3, "0")}`;
export const patternId = (n: number): number => 22000 + n;

/** Deterministic shuffle keyed by a string: the same source always compiles to the same file. */
export function shuffled<T>(arr: T[], seed: string): T[] {
  const out = [...arr];
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

type Ctx = {
  lex: Lexicon;
  /** Readings attested per character in the seed (lower-case). */
  readings: Map<string, Set<string>>;
  /** TBCL level per word where the official list has one. */
  tbcl: Map<string, number>;
  problems: string[];
  where: string;
  vocab: Map<string, Token>;
};

const plain = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC");

function makeCtx(): Ctx {
  const lex = loadLexicon();
  const readings = new Map<string, Set<string>>();
  type CharRow = { trad: string; pinyin: string | null; data?: { readings?: string[] } };
  for (const f of ["chars.json", "extra-chars.json"]) {
    if (!fs.existsSync(path.join(SEED, f))) continue;
    for (const r of read<CharRow[]>(f)) {
      const set = readings.get(r.trad) ?? new Set<string>();
      for (const p of [r.pinyin, ...(r.data?.readings ?? [])]) if (p) set.add(p.toLowerCase());
      readings.set(r.trad, set);
    }
  }
  const tbcl = new Map<string, number>();
  const info = read<Record<string, { tbcl?: number }>>("word-info.json");
  for (const [t, i] of Object.entries(info)) if (i.tbcl) tbcl.set(t, i.tbcl);
  for (const r of read<Array<{ trad: string; data?: { tbcl?: number } }>>("tbcl-words.json")) {
    if (r.data?.tbcl && !tbcl.has(r.trad)) tbcl.set(r.trad, r.data.tbcl);
  }
  return { lex, readings, tbcl, problems: [], where: "", vocab: new Map() };
}

/** Is every syllable of an override a reading the seed attests for that character (or its neutral tone)? */
function attested(ctx: Ctx, t: string, pinyin: string): boolean {
  const chars = [...t];
  const syls = pinyin.toLowerCase().split(/\s+/);
  if (chars.length !== syls.length) return false;
  return chars.every((c, i) => {
    const known = ctx.readings.get(c);
    if (!known) return false;
    const s = syls[i]!;
    return known.has(s) || (plain(s) === s && [...known].some((k) => plain(k) === s));
  });
}

/** Above the vocabulary budget? Words vetted in words.ts never are. */
function aboveBudget(ctx: Ctx, t: string): boolean {
  if (t in WORDS) return false;
  const level = ctx.tbcl.get(t);
  if (level !== undefined) return level > WORD_LEVEL;
  // No TBCL level (particles, a few everyday words): fall back on the TOCFL band, where ≤ 3 is beginner.
  const e = ctx.lex.words.get(t) ?? ([...t].length === 1 ? ctx.lex.chars.get(t) : undefined);
  return !e || e.level > 3;
}

/** One authored word → a display token, with the corrections from words.ts applied. */
function gtok(ctx: Ctx, raw: string): Token {
  const m = /^([^{]+)(?:\{([^|}]*)(?:\|([^}]*))?\})?$/.exec(raw.trim());
  if (!m) {
    ctx.problems.push(`${ctx.where}: bad token ${raw}`);
    return { t: raw };
  }
  const bare = m[1]!;
  if (!HAN.test(bare)) return { t: bare };
  // An inline {reading|gloss} wins; whatever it leaves empty comes from words.ts, then from the lexicon.
  const [fixP = "", fixG = ""] = (WORDS[bare] ?? "").split("|");
  const inline = Boolean(m[2]);
  const p = m[2] || fixP;
  const g = m[3] || fixG;
  if (p && !attested(ctx, bare, normalizePinyin(p) ?? p)) {
    ctx.problems.push(`${inline ? ctx.where : "words.ts"}: ${bare} "${p}" is not a reading the seed attests`);
  }
  if (!p && !ctx.lex.words.has(bare) && [...bare].length > 1) {
    ctx.problems.push(`${ctx.where}: ${bare} is not a lexicon word — split it, or add it to words.ts`);
  }
  let token: Token;
  try {
    token = tok(ctx.lex, p || g ? `${bare}{${p}|${g}}` : bare);
  } catch (e) {
    ctx.problems.push(`${ctx.where}: ${(e as Error).message}`);
    return { t: bare };
  }
  // Everything but names is lower-case; the lexicon capitalizes whatever is also a surname.
  if (token.p && !PROPER.has(bare)) token.p = token.p.toLowerCase();
  if (token.p) token.z = anyPinyinToZhuyin(token.p) ?? token.z;
  if (!token.p || !token.z) ctx.problems.push(`${ctx.where}: ${bare} has no reading`);
  if (!token.g) ctx.problems.push(`${ctx.where}: ${bare} has no gloss`);
  if (aboveBudget(ctx, bare)) ctx.problems.push(`${ctx.where}: ${bare} is above TBCL level ${WORD_LEVEL} — reword, or vet it in words.ts`);
  // One reading per word unless a sentence asks for another on purpose (得 de / děi).
  const seen = ctx.vocab.get(bare);
  if (seen && seen.p !== token.p && !inline) ctx.problems.push(`${ctx.where}: ${bare} is read both ${seen.p} and ${token.p}`);
  if (!seen && !inline) ctx.vocab.set(bare, token);
  return token;
}

/** Authored words of a sentence. A {reading|gloss} may hold spaces; a [bracketed] word is a cloze blank. */
const words = (zh: string): string[] => zh.match(/\[?[^\s{\]]+(?:\{[^}]*\})?\]?/g) ?? [];
const toks = (ctx: Ctx, zh: string): Token[] => words(zh).map((w) => gtok(ctx, w));

/** Prose with Chinese words in it: every run of Chinese characters becomes a token. */
function rich(ctx: Ctx, text: string): Rich {
  return text
    .split(HAN_RUN)
    .filter((part) => part !== "")
    .map((part) => (HAN.test(part) ? gtok(ctx, part) : part));
}

/** A whole sentence as one face token: text on one line, readings joined. */
function faceToken(tokens: Token[]): Token {
  const said = tokens.filter((t) => t.p);
  return { t: tokens.map((t) => t.t).join(""), p: said.map((t) => t.p).join(" "), z: said.map((t) => t.z).join(" ") };
}

function compilePractice(ctx: Ctx, p: PracticeSrc, id: string, itemId: number): Exercise | null {
  const base = { id, itemIds: [itemId] };
  switch (p.kind) {
    case "cloze": {
      const parts = words(p.zh);
      const blanks = parts.flatMap((w, i) => (/^\[.+\]$/.test(w) ? [i] : []));
      if (blanks.length !== 1) {
        ctx.problems.push(`${ctx.where}: a cloze needs exactly one [bracketed] word`);
        return null;
      }
      const blankIndex = blanks[0]!;
      const tokens = parts.map((w, i) => gtok(ctx, i === blankIndex ? w.slice(1, -1) : w));
      const answer = tokens[blankIndex]!;
      const options = shuffled([answer, ...p.wrong.map((w) => gtok(ctx, w))], id);
      return { ...base, type: "cloze", sentence: { tokens, en: p.en }, blankIndex, options, answer: answer.t };
    }
    case "order": {
      const tokens = toks(ctx, p.zh).filter((t) => !PUNCT.test(t.t));
      const bank = shuffled([...tokens, ...p.extra.map((w) => gtok(ctx, w))], id);
      return { ...base, type: "translate_to_zh", sentence: { tokens, en: p.en }, bank };
    }
    case "pick": {
      const faces = p.options.map((o) => ({ token: faceToken(toks(ctx, o)) }));
      const options = shuffled(faces, id);
      return {
        ...base,
        type: "pick",
        // A whole sentence ends in punctuation; a phrase or a number does not.
        prompt: p.options.every((o) => /[。？！]\s*$/.test(o)) ? "Pick the right sentence" : "Pick the right Chinese",
        stem: { text: p.en },
        options,
        answer: options.indexOf(faces[0]!),
        explain: p.explain,
        layout: "list",
      };
    }
    case "means": {
      const faces = p.options.map((text) => ({ text }));
      const options = shuffled(faces, id);
      return {
        ...base,
        type: "pick",
        prompt: "What does this mean?",
        stem: { token: faceToken(toks(ctx, p.zh)) },
        options,
        answer: options.indexOf(faces[0]!),
        explain: p.explain,
        layout: "list",
      };
    }
    case "en": {
      const answer = p.answer.trim().split(/\s+/);
      return {
        ...base,
        type: "translate_to_en",
        sentence: { tokens: toks(ctx, p.zh), en: p.answer },
        bank: shuffled([...answer, ...p.extra], id),
        answer,
      };
    }
  }
}

const QUICK = (e: Exercise): boolean => e.type === "cloze" || e.type === "pick";
const count = <T>(xs: T[]): Map<T, number> => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());
/** Does `bank` hold every member of `need`, as many times as it is needed? */
const holds = <T>(bank: T[], need: T[]): boolean => {
  const have = count(bank);
  return [...count(need)].every(([x, n]) => (have.get(x) ?? 0) >= n);
};

/** Checks on one compiled exercise that the schema cannot express. */
export function lintExercise(e: Exercise): string[] {
  const out: string[] = [];
  const texts = (ts: Token[]) => ts.map((t) => t.t);
  const unread = (ts: Token[]) => ts.filter((t) => HAN.test(t.t) && (!t.p || !t.z)).map((t) => t.t);
  if ("sentence" in e && unread(e.sentence.tokens).length) out.push(`no reading: ${unread(e.sentence.tokens).join(" ")}`);
  if (e.type === "cloze") {
    if (!texts(e.options).includes(e.answer)) out.push("the answer is not among the options");
    if (e.sentence.tokens[e.blankIndex]?.t !== e.answer) out.push("the blank is not the answer");
    if (new Set(texts(e.options)).size !== e.options.length) out.push("an option is repeated");
    if (e.options.length < 3) out.push("fewer than 3 options");
    if (unread(e.options).length) out.push(`no reading: ${unread(e.options).join(" ")}`);
  } else if (e.type === "translate_to_zh") {
    if (!holds(texts(e.bank), texts(e.sentence.tokens))) out.push("the tile bank cannot build the answer");
    if (e.sentence.tokens.length < 3) out.push("fewer than 3 tiles to order");
    if (e.sentence.tokens.some((t) => PUNCT.test(t.t))) out.push("punctuation in the answer");
    if (unread(e.bank).length) out.push(`no reading: ${unread(e.bank).join(" ")}`);
  } else if (e.type === "translate_to_en") {
    if (!holds(e.bank.map((w) => w.toLowerCase()), e.answer.map((w) => w.toLowerCase()))) out.push("the word bank cannot build the answer");
    if (e.bank.length <= e.answer.length) out.push("no distractor words");
  } else if (e.type === "pick") {
    if (e.answer < 0 || e.answer >= e.options.length) out.push("the answer is not among the options");
    const labels = e.options.map((o) => o.token?.t ?? o.text ?? "");
    if (new Set(labels).size !== labels.length) out.push("an option is repeated");
    if (e.options.length < 3) out.push("fewer than 3 options");
    for (const o of e.options) {
      if (o.token && (!o.token.p || !o.token.z)) out.push(`no reading: ${o.token.t}`);
      if (o.token && [...o.token.t].length > 14) out.push(`option too long for a phone: ${o.token.t}`);
    }
    if (e.stem?.token && [...e.stem.token.t].length > 5) out.push(`stem too long to show large: ${e.stem.token.t}`);
    if (e.stem?.token && (!e.stem.token.p || !e.stem.token.z)) out.push(`no reading: ${e.stem.token.t}`);
    if (!e.explain) out.push("no explanation");
  }
  return out;
}

function compilePoint(ctx: Ctx, src: PointSrc): GrammarNote {
  const key = keyOf(src.n);
  const at = (what: string) => (ctx.where = `${key} ${what}`);
  at("structure");
  const structure = rich(ctx, src.structure);
  at("explanation");
  const explanation = rich(ctx, src.why);
  const sentences = src.examples.map(([zh, en], i) => {
    at(`example ${i + 1}`);
    return { tokens: toks(ctx, zh), en };
  });
  const practice: Exercise[] = [];
  src.practice.forEach((p, i) => {
    at(`practice ${i + 1} (${p.kind})`);
    const built = compilePractice(ctx, p, `g${src.n}-${i}`, patternId(src.n));
    if (!built) return;
    const parsed = Exercise.safeParse(built);
    if (!parsed.success) {
      ctx.problems.push(`${ctx.where}: ${parsed.error.issues[0]?.message ?? "invalid exercise"}`);
      return;
    }
    for (const msg of lintExercise(parsed.data)) ctx.problems.push(`${ctx.where}: ${msg}`);
    practice.push(parsed.data);
  });
  const probes = practice.flatMap((e, i) => (QUICK(e) ? [i] : []));

  at("fields");
  const need = (ok: boolean, msg: string) => {
    if (!ok) ctx.problems.push(`${key}: ${msg}`);
  };
  need(src.title.length >= 3 && src.title.length <= 44, "title missing or over 44 characters");
  need(src.duo === "met" || src.duo === "missed", "duo must be met or missed");
  need(src.structure.trim().length > 0, "no structure");
  need(src.why.length >= 40 && src.why.length <= 280, `explanation should be one or two sentences (${src.why.length} characters)`);
  need(sentences.length >= 2 && sentences.length <= 3, "needs two or three examples");
  need(practice.length >= 2, "needs at least two practice items");
  need(probes.length >= 2, "needs two quick items (cloze / pick / means) for the diagnostic");
  need(src.duo === "met" || practice.length >= 3, "a missed point needs at least three practice items");
  need(src.duo === "met" || practice.some((e) => !QUICK(e)), "a missed point needs a sentence to build (order / en)");
  for (const s of sentences) {
    const bad = Sentence.safeParse(s);
    need(bad.success, "invalid example sentence");
    need(s.tokens.length <= 16, `example too long: ${s.tokens.map((t) => t.t).join("")}`);
  }
  const text = (r: Rich) => r.map((x) => (typeof x === "string" ? x : x.t)).join("");
  return {
    title: src.title,
    duo: src.duo,
    structure: text(structure),
    explanation: text(explanation),
    rich: { structure, explanation },
    sentences,
    practice,
    probes,
  };
}

export type Compiled = {
  notes: Record<string, GrammarNote>;
  problems: string[];
  /** Every Chinese word used, with the reading and gloss it compiled to. */
  vocab: Token[];
};

/** Compile every authored point and collect whatever is wrong with them. */
export function compile(points: PointSrc[] = POINTS): Compiled {
  const ctx = makeCtx();
  const official = read<Official[]>("grammar.json").filter((g) => g.level <= MAX_LEVEL);
  const byN = new Map(official.map((g) => [g.n, g]));
  const notes: Record<string, GrammarNote> = {};
  for (const src of [...points].sort((a, b) => a.n - b.n)) {
    const key = keyOf(src.n);
    if (!byN.has(src.n)) ctx.problems.push(`${key}: not a level 1–${MAX_LEVEL} point of the official list`);
    if (notes[key]) ctx.problems.push(`${key}: written twice`);
    notes[key] = compilePoint(ctx, src);
  }
  for (const g of official) if (!notes[g.key]) ctx.problems.push(`${g.key} (${g.title}): not written yet`);
  for (const t of Object.keys(WORDS)) {
    if (!ctx.vocab.has(t)) continue;
    const p = ctx.vocab.get(t)!.p ?? "";
    if (/[A-Z]/.test(p) && !PROPER.has(t)) ctx.problems.push(`words.ts: ${t} has a capital in ${p} but is not in PROPER`);
  }
  return { notes, problems: ctx.problems, vocab: [...ctx.vocab.values()] };
}

/** UPDATE statements that merge the notes into the pattern rows of an already-seeded database. */
export function patchSql(notes: Record<string, GrammarNote>): string {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  return (
    Object.entries(notes)
      .map(([key, note]) => `UPDATE items SET data = json_patch(COALESCE(data,'{}'), ${q(JSON.stringify(note))}) WHERE kind = 'pattern' AND trad = ${q(key)};`)
      .join("\n") + "\n"
  );
}

function main(): void {
  const args = process.argv.slice(2);
  const { notes, problems, vocab } = compile();
  if (args.includes("--vocab")) {
    for (const t of vocab) console.log(`${t.t}\t${t.p}\t${t.g}`);
    return;
  }
  const written = Object.keys(notes).length;
  const missed = Object.values(notes).filter((n) => n.duo === "missed").length;
  const items = Object.values(notes).reduce((n, x) => n + x.practice.length, 0);
  console.log(`grammar points: ${written} written (${missed} missed, ${written - missed} met), ${items} practice items, ${vocab.length} words`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):\n` + problems.map((p) => `  - ${p}`).join("\n"));
    if (!args.includes("--force")) process.exit(1);
  }
  if (args.includes("--check")) return;
  // One point per line: compact, and a diff shows which points changed.
  const lines = Object.entries(notes).map(([key, note]) => `${JSON.stringify(key)}:${JSON.stringify(note)}`);
  fs.writeFileSync(NOTES_PATH, `{\n${lines.join(",\n")}\n}\n`);
  console.log(`wrote ${path.relative(process.cwd(), NOTES_PATH)} (${(fs.statSync(NOTES_PATH).size / 1e3).toFixed(0)} KB)`);
  const sqlAt = args.indexOf("--sql");
  if (sqlAt >= 0 && args[sqlAt + 1]) {
    fs.writeFileSync(args[sqlAt + 1]!, patchSql(notes));
    console.log(`wrote ${args[sqlAt + 1]}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
