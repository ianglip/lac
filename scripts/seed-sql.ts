// Generate data/seed/seed.sql from the seed JSONs.
//
// Ids come from data/seed/ids.lock.json (see scripts/ids.ts) so review progress
// survives every re-seed. Rows are upserted: an existing item keeps its id and
// any keys the app added to `data`, and takes the seed's fields on top.
// item_components and glyphs are derived data and are rebuilt.
//
// Run:   npx tsx scripts/seed-sql.ts
// Apply: npx wrangler d1 execute lac --file data/seed/seed.sql --local|--remote
import fs from "node:fs";
import path from "node:path";
import { plainPinyin } from "../shared/pinyin";
import { AUTHORED_PATTERN_FIRST, IdLock, LESSON_WORD_FIRST, type ItemKind } from "./ids";

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
type Row = {
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string;
  data: Record<string, unknown>;
};
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
const readOr = <T>(n: string, fallback: T): T => (fs.existsSync(path.join(SEED, n)) ? read<T>(n) : fallback);

const words = read<Row[]>("words.json");
const chars = read<Row[]>("chars.json");
const components = read<Row[]>("components.json");
const decomp = read<Array<{ char: string; components: string[] }>>("decomp.json");
const extraWords = readOr<Array<Row & { id: number }>>("extra-words.json", []);
const tbclWords = readOr<Row[]>("tbcl-words.json", []);
const lessonWords = readOr<Row[]>("lesson-words.json", []); // words authored lessons introduce (scripts/build-lessons.ts)
const extraChars = readOr<Row[]>("extra-chars.json", []);
const extraComponents = readOr<Row[]>("extra-components.json", []);
type Part = { c: string; role: string; note?: string };
type CharInfo = { radical?: number; strokes?: number; simp?: string; etym?: Record<string, unknown>; parts?: Part[] };
const charInfo = readOr<Record<string, CharInfo>>("char-info.json", {});
const wordInfo = readOr<Record<string, Record<string, unknown>>>("word-info.json", {});
type Radical = {
  n: number; radical: string; variants: string[]; strokes: number; meaning: string; term: string | null;
  pinyin: string; zhuyin: string | null; count: number; examples: string[];
};
const radicals = readOr<Radical[]>("radicals.json", []);
const zhuyin = readOr<Row[]>("zhuyin.json", []);
type GrammarPoint = { key: string; n: number; title: string; level: number; star: boolean; stage: string; examples: string[] };
const grammar = readOr<GrammarPoint[]>("grammar.json", []);
// Authored on top of the official list by the Grammar mode: English titles, explanations, Duolingo coverage.
const grammarNotes = readOr<Record<string, Record<string, unknown>>>("grammar-notes.json", {});
// Corrected readings and meanings (scripts/enrich.ts, data/curated/glosses.json), keyed "kind|trad".
type Fix = { pinyin?: string; zhuyin?: string; gloss?: string; senses?: string[]; mainlandPr?: null };
const fixes = readOr<Record<string, Fix>>("fixes.json", {});
const withFix = (kind: ItemKind, r: Row): Row => {
  const f = fixes[`${kind}|${r.trad}`];
  if (!f) return r;
  const { pinyin, zhuyin, gloss, ...dataFix } = f;
  return {
    ...r,
    pinyin: pinyin ?? r.pinyin,
    zhuyin: zhuyin ?? r.zhuyin,
    gloss: gloss ?? r.gloss,
    // mainlandPr: null removes a stale key from rows already in the database (json_patch).
    data: { ...r.data, ...dataFix },
  };
};
type Glyph = { char: string; form: string; n: number; url: string; src: string; era: string | null; note: string | null };
const glyphs = readOr<Glyph[]>("glyphs.json", []);

const lock = new IdLock();
if (lock.size === 0) {
  // First run only: the ids production already uses — words, chars, components in file order.
  let id = 1;
  for (const w of words) lock.assign("word", w.trad, { fixed: id++ });
  for (const c of chars) lock.assign("char", c.trad, { fixed: id++ });
  for (const c of components) lock.assign("component", c.trad, { fixed: id++ });
}

const q = (s: string | null | undefined) => (s === null || s === undefined || s === "" ? "NULL" : `'${s.replace(/'/g, "''")}'`);
const out: string[] = [];

/** One statement per ~80 KB of rows: D1 rejects statements over 100 KB. */
function batched(head: string, rows: string[], tail = ""): void {
  const LIMIT = 80_000;
  let buf: string[] = [];
  let size = 0;
  const flush = () => {
    if (buf.length) out.push(`${head}\n${buf.join(",\n")}${tail};`);
    buf = [];
    size = 0;
  };
  for (const r of rows) {
    const bytes = Buffer.byteLength(r) + 2;
    if (size + bytes > LIMIT) flush();
    buf.push(r);
    size += bytes;
  }
  flush();
}

type Item = { id: number; kind: ItemKind; row: Row };
const items: Item[] = [];
const seen = new Set<string>();
function add(kind: ItemKind, row: Row, id: number): void {
  const key = `${kind}|${row.trad}`;
  if (seen.has(key)) throw new Error(`duplicate item ${key}`);
  seen.add(key);
  items.push({ id, kind, row: withFix(kind, row) });
}
const drop = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;

// ----- words -----
const withWordInfo = (w: Row): Row => ({ ...w, data: { ...w.data, ...(wordInfo[w.trad] ?? {}) } });
for (const w of words) add("word", withWordInfo(w), lock.assign("word", w.trad));
for (const w of extraWords) {
  const { id, ...row } = w;
  add("word", withWordInfo(row), lock.assign("word", w.trad, { fixed: id }));
}
for (const w of tbclWords) add("word", w, lock.assign("word", w.trad));
for (const w of lessonWords) {
  if (seen.has(`word|${w.trad}`)) continue; // the lexicon has caught up with it
  add("word", w, lock.assign("word", w.trad, { from: LESSON_WORD_FIRST }));
}

// ----- characters and components -----
const radicalOfVariant = new Map<string, Radical>();
for (const r of radicals) for (const v of r.variants) if (!radicalOfVariant.has(v)) radicalOfVariant.set(v, r);
const withCharInfo = (c: Row): Row => {
  const i = charInfo[c.trad] ?? {};
  const owner = radicalOfVariant.get(c.trad);
  return {
    ...c,
    data: drop({
      ...c.data,
      radical: i.radical ?? owner?.n,
      strokes: i.strokes,
      simp: i.simp,
      etym: i.etym,
      parts: i.parts,
      variantOf: owner?.radical,
    }),
  };
};
const charLike = new Map<string, number>(); // trad → id, characters first, then components
for (const c of [...chars, ...extraChars]) {
  const id = lock.assign("char", c.trad);
  add("char", withCharInfo(c), id);
  charLike.set(c.trad, id);
}
for (const c of [...components, ...extraComponents]) {
  if (seen.has(`char|${c.trad}`)) continue; // already a full character
  const id = lock.assign("component", c.trad);
  add("component", withCharInfo(c), id);
  if (!charLike.has(c.trad)) charLike.set(c.trad, id);
}

// ----- radicals, zhuyin symbols, grammar points -----
for (const r of radicals) {
  const i = charInfo[r.radical] ?? {};
  add(
    "radical",
    {
      trad: r.radical,
      pinyin: r.pinyin,
      zhuyin: r.zhuyin,
      gloss: r.meaning,
      data: drop({ n: r.n, variants: r.variants, strokes: r.strokes, term: r.term, count: r.count, examples: r.examples, etym: i.etym }),
    },
    lock.assign("radical", r.radical, { fixed: 20000 + r.n }),
  );
}
for (const z of zhuyin) add("zhuyin", z, lock.assign("zhuyin", z.trad));
for (const g of grammar) {
  const { key, title, ...rest } = g;
  add(
    "pattern",
    { trad: key, pinyin: null, zhuyin: null, gloss: title, data: { ...rest, ...(grammarNotes[key] ?? {}) } },
    lock.assign("pattern", key, { fixed: 22000 + g.n }),
  );
}
for (const [key, note] of Object.entries(grammarNotes)) {
  if (seen.has(`pattern|${key}`)) continue; // authored patterns outside the official list
  const { title, ...rest } = note as { title?: string };
  add("pattern", { trad: key, pinyin: null, zhuyin: null, gloss: title ?? key, data: rest }, lock.assign("pattern", key, { from: AUTHORED_PATTERN_FIRST }));
}

batched(
  "INSERT INTO items (id,kind,trad,pinyin,zhuyin,gloss,data,plain) VALUES",
  items.map(
    ({ id, kind, row: r }) =>
      `(${id},${q(kind)},${q(r.trad)},${q(r.pinyin)},${q(r.zhuyin)},${q(r.gloss)},${q(JSON.stringify(r.data ?? {}))},${q(
        r.pinyin ? plainPinyin(r.pinyin) : null,
      )})`,
  ),
  "\nON CONFLICT(id) DO UPDATE SET kind=excluded.kind, trad=excluded.trad, pinyin=excluded.pinyin, zhuyin=excluded.zhuyin, " +
    "gloss=excluded.gloss, data=json_patch(COALESCE(items.data,'{}'), excluded.data), plain=excluded.plain",
);

// ----- character → component links (the shape), with the role each part plays when known -----
out.push(`DELETE FROM item_components;`);
{
  const shape = new Map(decomp.map((d) => [d.char, d.components]));
  const rows: string[] = [];
  let typed = 0;
  for (const [ch, id] of charLike) {
    const parts = charInfo[ch]?.parts ?? [];
    const roleOf = new Map(parts.map((p) => [p.c, p.role]));
    // The IDS shape split is what the eye sees; where there is none, fall back to the etymological parts.
    const comps = shape.get(ch) ?? parts.map((p) => p.c);
    const used = new Set<string>();
    comps.forEach((comp, position) => {
      const cid = charLike.get(comp);
      if (!cid || cid === id || used.has(`${cid}`)) return;
      used.add(`${cid}`);
      const role = roleOf.get(comp) ?? null;
      if (role) typed++;
      rows.push(`(${id},${cid},${q(role)},${position})`);
    });
  }
  batched("INSERT OR IGNORE INTO item_components (char_item_id, component_item_id, role, position) VALUES", rows);
  console.log(`component links: ${rows.length} (${typed} with a role)`);
}

// A component that has since become a full character leaves its old component row behind
// in databases seeded earlier; drop it unless review history points at it.
{
  const stale = lock
    .entries()
    .filter(([key]) => key.startsWith("component|") && seen.has(`char|${key.slice("component|".length)}`))
    .map(([, id]) => id);
  if (stale.length) {
    out.push(
      `DELETE FROM items WHERE id IN (${stale.join(",")}) AND id NOT IN (SELECT item_id FROM mastery) ` +
        `AND id NOT IN (SELECT item_id FROM attempts WHERE item_id IS NOT NULL) AND id NOT IN (SELECT item_id FROM error_bank);`,
    );
  }
}

// ----- attested ancient forms -----
out.push(`DELETE FROM glyphs;`);
batched(
  "INSERT OR REPLACE INTO glyphs (char, form, n, url, src, era, note) VALUES",
  glyphs.map((g) => `(${q(g.char)},${q(g.form)},${g.n},${q(g.url)},${q(g.src)},${q(g.era)},${q(g.note)})`),
);

if (lock.added) lock.save();
fs.writeFileSync(path.join(SEED, "seed.sql"), out.join("\n\n") + "\n");
const count = (k: ItemKind) => items.filter((i) => i.kind === k).length;
console.log(
  `items: ${items.length} — ${(["word", "char", "component", "radical", "zhuyin", "pattern"] as const).map((k) => `${k} ${count(k)}`).join(", ")}`,
);
console.log(`ids.lock.json: ${lock.size} ids (${lock.added} new)`);
console.log(`seed.sql: ${out.length} statements, ${(fs.statSync(path.join(SEED, "seed.sql")).size / 1e6).toFixed(2)} MB`);
