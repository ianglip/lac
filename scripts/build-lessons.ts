// Build the authored lessons: data/lessons/<track>/<nn>-<slug>.ts → validated
// packs → data/seed/lessons.sql.
//
//   npm run data:lessons              build, lint, write the locks and lessons.sql
//   npm run data:lessons -- --check   build and lint only, write nothing
//   npm run data:lessons -- --review [slug]   also print every word with its reading and gloss
//
// Each lesson keeps its pack id forever (data/lessons/packs.lock.json, from
// 1001). Words the lexicon lacks get item ids from 40001 (data/seed/ids.lock.json)
// and are written to data/seed/lesson-words.json, which the seed also loads.
// lessons.sql upserts those words, the packs and the lesson path, and never
// touches done_at. Apply it with:
//   npx wrangler d1 execute lac --local --file data/seed/lessons.sql
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildLesson, type BuiltLesson, type LessonDef, type Track, TRACKS, type Where } from "../data/lessons/lib/author";
import { type Ctx, isHan, levelOf, loadContext } from "../data/lessons/lib/context";
import { GLOSSARY, GLOSSARY_CONFLICTS, type GlossaryEntry } from "../data/lessons/lib/glossary";
import { introducedBy, type Issue, lintLesson } from "../data/lessons/lib/lint";
import { plainPinyin } from "../shared/pinyin";
import { type Exercise, Pack, type Token } from "../shared/schemas";
import { IdLock, LESSON_WORD_FIRST } from "./ids";

const ROOT = path.join(import.meta.dirname, "..");
export type Paths = {
  lessonsDir: string; // <track>/<nn>-<slug>.ts
  packLock: string; // slug → pack id
  idLock: string; // kind|trad → item id
  lessonWords: string; // words the lexicon lacks
  sql: string;
};
export const PATHS: Paths = {
  lessonsDir: path.join(ROOT, "data", "lessons"),
  packLock: path.join(ROOT, "data", "lessons", "packs.lock.json"),
  idLock: path.join(ROOT, "data", "seed", "ids.lock.json"),
  lessonWords: path.join(ROOT, "data", "seed", "lesson-words.json"),
  sql: path.join(ROOT, "data", "seed", "lessons.sql"),
};

/** Authored lessons own pack ids FIRST_PACK_ID … RESERVED_PACK_ID - 1. */
export const FIRST_PACK_ID = 1001;
/** A placeholder row here keeps the packs the app stores itself (reviews, writing drills) above the lesson block. */
export const RESERVED_PACK_ID = 9999;

/** slug → pack id, append-only: a lesson keeps its id when it is renumbered, and a removed lesson's id is never reused. */
export class PackLock {
  private ids: Map<string, number>;
  added = 0;
  constructor(private file: string) {
    const raw = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, number>) : {};
    this.ids = new Map(Object.entries(raw));
    if (new Set(this.ids.values()).size !== this.ids.size) throw new Error(`${file} holds a duplicate pack id`);
  }
  get(slug: string): number | undefined {
    return this.ids.get(slug);
  }
  assign(slug: string): number {
    const have = this.ids.get(slug);
    if (have !== undefined) return have;
    const id = Math.max(FIRST_PACK_ID - 1, ...this.ids.values()) + 1;
    if (id >= RESERVED_PACK_ID) throw new Error("the lesson pack id block is full");
    this.ids.set(slug, id);
    this.added++;
    return id;
  }
  save(): void {
    const sorted = [...this.ids.entries()].sort((a, b) => a[1] - b[1]);
    fs.writeFileSync(this.file, "{\n" + sorted.map(([k, v]) => `  ${JSON.stringify(k)}: ${v}`).join(",\n") + "\n}\n");
  }
}

export type Source = Where & { file: string };

/** Lesson files, in path order: track, then number. */
export function discover(dir: string): Source[] {
  const out: Source[] = [];
  for (const track of TRACKS) {
    const folder = path.join(dir, track);
    if (!fs.existsSync(folder)) continue;
    const seen = new Map<number, string>();
    for (const name of fs.readdirSync(folder).sort()) {
      const m = /^(\d+)-([a-z0-9]+(?:-[a-z0-9]+)*)\.ts$/.exec(name);
      if (!m) throw new Error(`${track}/${name}: lesson files are named <nn>-<slug>.ts (lowercase, hyphens)`);
      const ord = Number(m[1]);
      if (seen.has(ord)) throw new Error(`${track}: ${name} and ${seen.get(ord)} share the number ${ord}`);
      seen.set(ord, name);
      out.push({ track, ord, slug: `${track}/${m[2]}`, file: path.join(folder, name) });
    }
    const slugs = out.filter((s) => s.track === track).map((s) => s.slug);
    if (new Set(slugs).size !== slugs.length) throw new Error(`${track}: two lessons share a slug`);
  }
  return out.sort((a, b) => TRACKS.indexOf(a.track) - TRACKS.indexOf(b.track) || a.ord - b.ord);
}

export type LessonWord = { trad: string; pinyin: string; zhuyin: string; gloss: string; data: { source: "lesson" } };
export type Build = {
  lessons: Array<BuiltLesson & { id: number }>;
  issues: Array<Issue & { slug: string }>;
  words: Array<LessonWord & { id: number }>;
  ctx: Ctx;
  /** Write the locks, lesson-words.json and lessons.sql. Refuses when there are issues. */
  write: () => void;
};

/** Build and lint every lesson under `paths.lessonsDir`. Nothing is written until `write()`. */
export async function buildAll(
  paths: Paths = PATHS,
  glossary: Record<string, GlossaryEntry> = GLOSSARY,
  opts: { only?: string } = {},
): Promise<Build> {
  const idLock = new IdLock(paths.idLock);
  const packLock = new PackLock(paths.packLock);
  const ctx = loadContext({
    ids: Object.fromEntries(idLock.entries()),
    assign: (trad) => idLock.assign("word", trad, { from: LESSON_WORD_FIRST }),
    glossary,
  });

  const lessons: Build["lessons"] = [];
  const issues: Build["issues"] = [];
  const introduced = new Map<Track, Set<string>>();
  if (glossary === GLOSSARY) for (const c of GLOSSARY_CONFLICTS) issues.push({ rule: "gloss", at: "glossary", message: c, slug: "glossary" });
  // --only a,b,c: build just the lessons whose slugs start with one of these (checking one unit while
  // others are being written). Never written.
  const only = opts.only?.split(",").map((s) => s.trim()).filter(Boolean);
  const sources = discover(paths.lessonsDir).filter((s) => !only?.length || only.some((p) => s.slug.startsWith(p)));
  for (const src of sources) {
    const mod = (await import(pathToFileURL(src.file).href)) as { default?: LessonDef };
    if (!mod.default?.body) throw new Error(`${src.slug}: the file must \`export default lesson(…)\``);
    const built = buildLesson(mod.default, src, ctx);
    const prior = introduced.get(src.track) ?? new Set<string>();
    for (const i of lintLesson(built, ctx, prior)) issues.push({ ...i, slug: src.slug });
    introduced.set(src.track, new Set([...prior, ...introducedBy(built)]));
    lessons.push({ ...built, pack: Pack.safeParse(built.pack).data ?? built.pack, id: packLock.assign(src.slug) });
  }

  const words = [...ctx.lessonWords.values()]
    .sort((a, b) => a.id - b.id)
    .map((w) => ({ id: w.id, trad: w.trad, pinyin: w.pinyin, zhuyin: w.zhuyin, gloss: w.gloss, data: { source: "lesson" as const } }));

  const write = () => {
    if (opts.only) throw new Error("--only builds are for checking; build everything to write");
    if (issues.length) throw new Error("lessons with lint issues are not written");
    if (idLock.added) idLock.save();
    if (packLock.added) packLock.save();
    fs.writeFileSync(paths.lessonWords, JSON.stringify(words.map(({ id: _id, ...w }) => w), null, 1) + "\n");
    fs.writeFileSync(paths.sql, lessonsSql(lessons, words));
  };
  return { lessons, issues, words, ctx, write };
}

const q = (s: string | null | undefined): string => (s === null || s === undefined || s === "" ? "NULL" : `'${s.replace(/'/g, "''")}'`);

/** The statements that install the lessons. Safe to apply again and again: progress (done_at) is never written. */
export function lessonsSql(lessons: Build["lessons"], words: Build["words"]): string {
  const out: string[] = ["-- Generated by scripts/build-lessons.ts from data/lessons — do not edit."];
  if (words.length) {
    out.push(
      "INSERT INTO items (id,kind,trad,pinyin,zhuyin,gloss,data,plain) VALUES\n" +
        words
          .map((w) => `(${w.id},'word',${q(w.trad)},${q(w.pinyin)},${q(w.zhuyin)},${q(w.gloss)},${q(JSON.stringify(w.data))},${q(plainPinyin(w.pinyin))})`)
          .join(",\n") +
        "\nON CONFLICT(id) DO UPDATE SET kind=excluded.kind, trad=excluded.trad, pinyin=excluded.pinyin, zhuyin=excluded.zhuyin, " +
        "gloss=excluded.gloss, data=json_patch(COALESCE(items.data,'{}'), excluded.data), plain=excluded.plain;",
    );
  }
  // Packs the app stores itself take max(id)+1: this row keeps them out of the lesson id block.
  out.push(
    `INSERT OR IGNORE INTO packs (id, kind, title, status, data) VALUES (${RESERVED_PACK_ID}, 'placement', ` +
      `'reserved — ids ${FIRST_PACK_ID}–${RESERVED_PACK_ID - 1} belong to authored lessons', 'reserved', '{}');`,
  );
  for (const l of lessons) {
    out.push(
      `INSERT INTO packs (id, kind, title, topic, status, data) VALUES (${l.id}, 'lesson', ${q(l.title)}, ${q(l.slug)}, 'ready', ${q(JSON.stringify(l.pack))})\n` +
        "ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, title=excluded.title, topic=excluded.topic, status='ready', data=excluded.data;",
    );
  }
  if (lessons.length) {
    out.push(
      "INSERT INTO lessons (id, slug, track, unit, ord, title, focus, grammar) VALUES\n" +
        lessons
          .map((l) => `(${l.id},${q(l.slug)},${q(l.track)},${l.unit},${l.ord},${q(l.title)},${q(l.focus)},${q(JSON.stringify(l.grammar))})`)
          .join(",\n") +
        "\nON CONFLICT(id) DO UPDATE SET slug=excluded.slug, track=excluded.track, unit=excluded.unit, ord=excluded.ord, " +
        "title=excluded.title, focus=excluded.focus, grammar=excluded.grammar;",
    );
  }
  // A lesson taken out of the repo leaves the path; its pack stays, so old attempts still point at something.
  out.push(`DELETE FROM lessons WHERE id NOT IN (${lessons.map((l) => l.id).join(",") || "0"});`);
  return out.join("\n\n") + "\n";
}

// ----- command line -----

function tokensOf(ex: Exercise, texts: Token[]): Token[] {
  const out: Token[] = [...texts];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const o = node as Record<string, unknown>;
      if (typeof o.t === "string") out.push(o as unknown as Token);
      else Object.values(o).forEach(walk);
    }
  };
  walk(ex);
  return out;
}

function review(build: Build, only: string | undefined): void {
  for (const l of build.lessons) {
    if (only && !l.slug.includes(only)) continue;
    console.log(`\n${l.slug} — ${l.title}\n  ${l.focus}`);
    const seen = new Map<string, Token>();
    for (const ex of l.pack.exercises) for (const t of tokensOf(ex, l.texts[ex.id] ?? [])) if (isHan(t.t) && !seen.has(`${t.t}|${t.p}`)) seen.set(`${t.t}|${t.p}`, t);
    for (const t of seen.values()) {
      const src = build.ctx.glossary.get(t.t)?.p ? "glossary" : build.ctx.lex.words.has(t.t) || build.ctx.lex.chars.has(t.t) ? "seed" : "chars";
      console.log(`  ${t.t.padEnd(6, "　")} ${(t.p ?? "—").padEnd(18)} ${(t.z ?? "—").padEnd(16, "　")} L${levelOf(build.ctx, t.t)}  ${src.padEnd(8)} ${t.g ?? "—"}`);
    }
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
  const build = await buildAll(PATHS, GLOSSARY, { only });
  if (args.includes("--review")) review(build, args[args.indexOf("--review") + 1]);
  console.log("");
  for (const l of build.lessons) {
    const mine = build.issues.filter((i) => i.slug === l.slug);
    const cards = l.pack.exercises.filter((e) => ["sound_card", "etym_card", "radical_card", "pattern_card"].includes(e.type)).length;
    console.log(`${mine.length ? "✗" : "✓"} ${l.id} ${l.slug} — ${l.pack.exercises.length} exercises (${cards} cards) · new: ${introducedBy(l).join(" ") || "—"}`);
    for (const i of mine) console.log(`    [${i.rule}] ${i.at}: ${i.message}`);
  }
  for (const i of build.issues.filter((i) => i.slug === "glossary")) console.log(`✗ glossary: ${i.message}`);
  if (build.issues.length) {
    console.error(`\n${build.issues.length} issue(s) — nothing written.`);
    process.exit(1);
  }
  if (args.includes("--check") || only) {
    console.log(`\n${build.lessons.length} lessons pass. (--check: nothing written)`);
    return;
  }
  build.write();
  console.log(`\n${build.lessons.length} lessons, ${build.words.length} lesson words → ${path.relative(ROOT, PATHS.sql)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
