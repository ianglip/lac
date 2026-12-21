// Authored lessons: the build (pack ids, lesson-word ids), the lint (one failing
// fixture per rule), 一/不 tone change, lessons.sql and the lesson path.
// Nothing here writes to the repo: every lock and output goes to a temp folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildLesson, type BuiltLesson, lesson, type LessonBuilder, type LessonMeta, oracle, simp, TRACKS } from "../data/lessons/lib/author";
import { type Ctx, loadContext, type Problem, resolve, tokenize } from "../data/lessons/lib/context";
import { GLOSSARY } from "../data/lessons/lib/glossary";
import { type Issue, lintLesson, MAX_EXERCISES, MAX_NEW_WORDS, MIN_EXERCISES, type Rule } from "../data/lessons/lib/lint";
import { type Build, buildAll, FIRST_PACK_ID, lessonsSql, PATHS, type Paths, RESERVED_PACK_ID } from "../scripts/build-lessons";
import { IdLock, LESSON_WORD_FIRST } from "../scripts/ids";
import { isAccepted } from "../shared/answers";
import { type Exercise, Pack } from "../shared/schemas";
import { type LessonRow, pathOf } from "../src/worker/modes/lessons";

// ----- a temp folder holding copies of the real locks (taken once, so every test compares against the same snapshot) -----
const LIB = path.join(PATHS.lessonsDir, "lib");
const real = {
  packLock: fs.readFileSync(PATHS.packLock, "utf8"),
  idLock: fs.readFileSync(PATHS.idLock, "utf8"),
  lessonWords: fs.readFileSync(PATHS.lessonWords, "utf8"),
};
const realPacks = JSON.parse(real.packLock) as Record<string, number>;
const realIds = JSON.parse(real.idLock) as Record<string, number>;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lac-lessons-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Paths whose locks and outputs are fresh copies in `tmp/<name>`; lessons are read from `lessonsDir`. */
function tempPaths(name: string, lessonsDir = PATHS.lessonsDir): Paths {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  const paths: Paths = {
    lessonsDir,
    packLock: path.join(dir, "packs.lock.json"),
    idLock: path.join(dir, "ids.lock.json"),
    lessonWords: path.join(dir, "lesson-words.json"),
    sql: path.join(dir, "lessons.sql"),
  };
  fs.writeFileSync(paths.packLock, real.packLock);
  fs.writeFileSync(paths.idLock, real.idLock);
  fs.writeFileSync(paths.lessonWords, real.lessonWords);
  return paths;
}

// ----- one context and a minimal valid lesson, for the lint fixtures -----
const fixtureLock = new IdLock(tempPaths("fixtures").idLock); // a temp copy, never saved
const ctx: Ctx = loadContext({
  ids: Object.fromEntries(fixtureLock.entries()),
  assign: (trad) => fixtureLock.assign("word", trad, { from: LESSON_WORD_FIRST }),
});

type Body = (l: LessonBuilder) => void;
type Hooks = { first?: Body; middle?: Body; last?: Body };
const META: LessonMeta = { title: "需要 — do you need a bag?", canDo: "Understand and answer the checkout question “do you need a bag?”." };

/**
 * The smallest lesson that lints clean: two new words above the level-1 budget
 * (需要 and 袋子, level 2), recognition, then production. A fixture adds its
 * mistake at the start, between recognition and production, or at the end.
 */
function base(h: Hooks = {}): Body {
  return (l) => {
    h.first?.(l);
    l.word("需要");
    l.word("袋子");
    l.means("袋子", ["coffee", "tea", "today"]);
    l.which("需要", ["有", "是"]);
    l.pick("Which one is “bag”?", "袋子", ["咖啡", "茶"]);
    l.hear("你 需要 袋子 嗎 ？", "Do you need a bag?", ["Do you have tea?", "Is this coffee?"]);
    l.cloze("你 [需要] 袋子 嗎 ？", "Do you need a bag?", ["是", "很"]);
    l.match(["需要", "袋子", "咖啡", "茶"]);
    h.middle?.(l);
    l.toEn("我 需要 袋子 。", "I need a bag.", ["tea", "you"]);
    l.listen("你 需要 茶 嗎 ？", "Do you need tea?", ["袋子", "咖啡"]);
    l.toZh("我 不 需要 袋子 。", "I don't need a bag.", ["茶", "有"]);
    l.toZh("我 要 咖啡 。", "I want coffee.", ["需要", "你"]);
    h.last?.(l);
  };
}

let fixtureN = 0;
/** Build a lesson from a body against the fixture context. */
function build(body: Body = base(), meta: Partial<LessonMeta> = {}, c: Ctx = ctx): BuiltLesson {
  fixtureN++;
  return buildLesson(lesson({ ...META, ...meta }, body), { track: "life", ord: fixtureN, slug: `life/fixture-${fixtureN}` }, c);
}
const rulesOf = (issues: Issue[]): Rule[] => [...new Set(issues.map((i) => i.rule))].sort();
const exerciseOf = <T extends Exercise["type"]>(b: BuiltLesson, type: T): Extract<Exercise, { type: T }> =>
  b.pack.exercises.find((e): e is Extract<Exercise, { type: T }> => e.type === type)!;

// ----- the pilots -----

describe("the pilot lessons", () => {
  let built: Build;
  beforeAll(async () => {
    built = await buildAll(tempPaths("pilots"));
  });

  it("build with no lint issues", () => {
    expect(built.issues).toEqual([]);
  });

  it("sit on the pack ids packs.lock.json gives them, the pilots first", () => {
    expect(built.lessons.length).toBeGreaterThanOrEqual(3);
    expect(Object.fromEntries(built.lessons.map((l) => [l.slug, l.id]))).toEqual(realPacks);
    expect([realPacks["foundations/speech"], realPacks["grammar/bi"], realPacks["life/convenience-store"]]).toEqual([
      FIRST_PACK_ID,
      FIRST_PACK_ID + 1,
      FIRST_PACK_ID + 2,
    ]);
  });

  it(`have ${MIN_EXERCISES}–${MAX_EXERCISES} exercises and parse as packs`, () => {
    for (const l of built.lessons) {
      expect(l.pack.exercises.length, l.slug).toBeGreaterThanOrEqual(MIN_EXERCISES);
      expect(l.pack.exercises.length, l.slug).toBeLessThanOrEqual(MAX_EXERCISES);
      expect(Pack.safeParse(l.pack).success, l.slug).toBe(true);
    }
  });

  describe("lessons.sql", () => {
    let sql: string;
    beforeAll(() => {
      sql = lessonsSql(built.lessons, built.words);
    });

    it("never writes done_at", () => {
      expect(sql).not.toMatch(/done_at/);
    });

    it("keeps the reserved pack with INSERT OR IGNORE", () => {
      expect(sql).toContain(`INSERT OR IGNORE INTO packs (id, kind, title, status, data) VALUES (${RESERVED_PACK_ID}, 'placement', `);
    });

    it("upserts one pack row per lesson, and the lesson words", () => {
      for (const l of built.lessons) {
        expect(sql).toContain(`INSERT INTO packs (id, kind, title, topic, status, data) VALUES (${l.id}, 'lesson', `);
      }
      expect(sql.match(/^ON CONFLICT\(id\) DO UPDATE SET kind=excluded\.kind, title=excluded\.title, topic=/gm)).toHaveLength(built.lessons.length);
      for (const w of built.words) expect(sql).toContain(`(${w.id},'word','${w.trad}',`);
    });
  });
});

// ----- ids across rebuilds -----

describe("ids across rebuilds", () => {
  const idsOf = (b: Build) => ({
    packs: b.lessons.map((l) => [l.slug, l.id]),
    words: b.words.map((w) => [w.trad, w.id]),
  });

  it("a rebuild after write() gives the same pack and lesson-word ids, the ones already locked", async () => {
    const paths = tempPaths("rebuild");
    const first = await buildAll(paths);
    first.write();
    const second = await buildAll(paths);
    expect(idsOf(second)).toEqual(idsOf(first));

    expect(first.words.length).toBeGreaterThan(0);
    for (const w of first.words) {
      expect(w.id, w.trad).toBeGreaterThanOrEqual(LESSON_WORD_FIRST);
      expect(realIds[`word|${w.trad}`], w.trad).toBe(w.id);
    }
    // Nothing new to lock: the locks are left as they were; the outputs are what lessonsSql makes.
    expect(fs.readFileSync(paths.idLock, "utf8")).toBe(real.idLock);
    expect(fs.readFileSync(paths.packLock, "utf8")).toBe(real.packLock);
    expect(fs.readFileSync(paths.sql, "utf8")).toBe(lessonsSql(first.lessons, first.words));
  });

  it("a new lesson takes the next pack id and a new word the next word id; nothing else moves and the locks only grow", async () => {
    // A copy of data/lessons with every lesson file pointing at the real lib/, plus one new lesson.
    const dir = path.join(tmp, "with-new", "lessons");
    for (const track of TRACKS) {
      const from = path.join(PATHS.lessonsDir, track);
      if (!fs.existsSync(from)) continue;
      fs.mkdirSync(path.join(dir, track), { recursive: true });
      for (const f of fs.readdirSync(from)) {
        const src = fs.readFileSync(path.join(from, f), "utf8").replaceAll('from "../lib/', `from "${LIB}/`);
        fs.writeFileSync(path.join(dir, track, f), src);
      }
    }
    // The new lesson file hands over a definition from this test (so its body stays typed here).
    const hotTea = lesson(
      { title: "熱茶 — hot tea", canDo: "Ask for hot tea." },
      base({
        middle: (l) => {
          l.word("熱茶");
          l.means("熱茶", ["coffee", "bag"]);
        },
      }),
    );
    (globalThis as Record<string, unknown>).__lacNewLesson = hotTea;
    fs.writeFileSync(path.join(dir, "life", "99-hot-tea.ts"), "export default (globalThis as Record<string, unknown>).__lacNewLesson;\n");
    const glossary = { ...GLOSSARY, 熱茶: ["rè chá", "hot tea"] as [string, string] };

    const paths = tempPaths("with-new", dir);
    const idsBefore = readJson<Record<string, number>>(paths.idLock);
    const packsBefore = readJson<Record<string, number>>(paths.packLock);
    const b = await buildAll(paths, glossary);
    expect(b.issues).toEqual([]);

    // Pack ids: the pilots keep theirs, the new lesson takes the next one.
    const nextPack = Math.max(...Object.values(packsBefore)) + 1;
    expect(Object.fromEntries(b.lessons.map((l) => [l.slug, l.id]))).toEqual({ ...packsBefore, "life/hot-tea": nextPack });

    // Word ids: the pilots' lesson words keep theirs, 熱茶 takes a fresh one in the lesson-word block.
    const tea = b.words.find((w) => w.trad === "熱茶")!;
    expect(tea).toBeDefined();
    expect(tea.id).toBeGreaterThanOrEqual(LESSON_WORD_FIRST);
    expect(Object.values(idsBefore)).not.toContain(tea.id);
    for (const w of b.words) if (w !== tea) expect(idsBefore[`word|${w.trad}`], w.trad).toBe(w.id);

    b.write();
    const idsAfter = readJson<Record<string, number>>(paths.idLock);
    expect(idsAfter).toEqual({ ...idsBefore, "word|熱茶": tea.id }); // append-only: every old entry kept as it was
    expect(readJson(paths.packLock)).toEqual({ ...packsBefore, "life/hot-tea": nextPack });

    // And once locked, they stay.
    const again = await buildAll(paths, glossary);
    expect(idsOf(again)).toEqual(idsOf(b));
  });
});

// ----- the lint -----

describe("other accepted orders (toZh accept)", () => {
  it("are carried on the exercise without punctuation and accepted when graded", () => {
    const b = build(base({ last: (l) => l.toZh("我 不 要 袋子 。", "I don't want a bag.", ["茶"], { accept: ["袋子 我 不 要 。"] }) }));
    expect(lintLesson(b, ctx)).toEqual([]);
    const ex = b.pack.exercises.filter((e) => e.type === "translate_to_zh").at(-1) as Extract<Exercise, { type: "translate_to_zh" }>;
    expect(ex.accept).toEqual(["袋子我不要"]);
    const answer = ex.sentence.tokens.map((t) => t.t).join("");
    expect(isAccepted("袋子我不要", answer, ex.accept)).toBe(true);
    expect(isAccepted("我不要袋子", answer, ex.accept)).toBe(true);
    expect(isAccepted("我要袋子", answer, ex.accept)).toBe(false);
  });
});

describe("the lint", () => {
  it("passes the minimal base lesson (so each fixture below fails for its own reason)", () => {
    const b = build();
    expect(b.pack.exercises.length).toBeGreaterThanOrEqual(MIN_EXERCISES);
    expect(lintLesson(b, ctx)).toEqual([]);
  });

  it("allows a simplified form shown on purpose as “the form you know”", () => {
    const b = build(base({ middle: (l) => l.pick("Which is 这个 in traditional characters?", "這個", ["咖啡"], { stem: simp("这个") }) }));
    expect(lintLesson(b, ctx)).toEqual([]);
  });

  type Fixture = { rule: Rule; why: string; body?: Body; meta?: Partial<LessonMeta>; mutate?: (b: BuiltLesson) => void };
  const baseLength = build().pack.exercises.length;
  const FIXTURES: Fixture[] = [
    { rule: "schema", why: "a match with two pairs (a pack needs 3–6)", body: base({ middle: (l) => l.match(["咖啡", "茶"]) }) },
    // The builder numbers exercises itself, so a shared id needs an edit after building.
    {
      rule: "schema",
      why: "two exercises share an id",
      mutate: (b) => {
        b.pack.exercises[3]!.id = b.pack.exercises[2]!.id;
      },
    },
    { rule: "reading", why: "a polyphone (分 fēn / fèn) the glossary does not confirm", body: base({ middle: (l) => l.means("分{|minute}", ["tea", "coffee"]) }) },
    // The builder only emits tokens with both readings or reports a problem.
    {
      rule: "reading",
      why: "a token without zhuyin",
      mutate: (b) => {
        delete exerciseOf(b, "translate_to_en").sentence.tokens[0]!.z;
      },
    },
    { rule: "gloss", why: "a word with no vetted gloss (忙)", body: base({ middle: (l) => l.means("忙", ["to drink", "to see"], "busy") }) },
    {
      rule: "bank",
      why: "another accepted order that needs a tile the bank lacks",
      body: base({ last: (l) => l.toZh("我 要 茶 。", "I want tea.", ["你"], { accept: ["茶 我 要 喝 。"] }) }),
    },
    { rule: "syntax", why: "a cloze with no [blank]", body: base({ middle: (l) => l.cloze("我 要 茶 。", "I want tea.", ["很", "是"]) }) },
    // The builder always puts the answer's tiles in the bank.
    {
      rule: "bank",
      why: "a tile bank that cannot build the answer",
      mutate: (b) => {
        const ex = exerciseOf(b, "translate_to_zh");
        ex.bank = ex.bank.filter((t) => t.t !== ex.sentence.tokens[0]!.t);
      },
    },
    { rule: "cloze", why: "the answer twice among the options", body: base({ middle: (l) => l.cloze("我 要 [茶] 。", "I want tea.", ["茶", "很"]) }) },
    { rule: "choice", why: "a wrong meaning equal to the right one", body: base({ middle: (l) => l.means("茶", ["tea", "coffee"]) }) },
    { rule: "simplified", why: "simplified 这 in a prompt, not shown on purpose", body: base({ middle: (l) => l.pick("Which is 这个 in traditional characters?", "這個", ["咖啡"]) }) },
    {
      rule: "new-words",
      why: `${MAX_NEW_WORDS + 1} new words (2 + 7 radicals)`,
      body: base({ middle: (l) => ["水", "火", "木", "人", "日", "月", "女"].forEach((r) => l.radical(r, { note: "A radical.", examples: [] })) }),
    },
    { rule: "order", why: "袋子 tested before its card", body: base({ first: (l) => l.means("袋子", ["coffee", "tea"]) }) },
    { rule: "level", why: "次 (level 2) used and never introduced", body: base({ middle: (l) => l.means("次", ["tea", "coffee"]) }) },
    { rule: "unused", why: "加熱 introduced and never practised", body: base({ middle: (l) => l.word("加熱") }) },
    { rule: "glyph", why: "an oracle-bone form of 水 beyond those attested", body: base({ middle: (l) => l.pick("Which drawing is water?", oracle("水", 99), [oracle("火")]) }) },
    { rule: "focus", why: "no canDo line", meta: { canDo: "" } },
    {
      rule: "length",
      why: `${MAX_EXERCISES + 1} exercises`,
      body: base({ middle: (l) => Array.from({ length: MAX_EXERCISES + 1 - baseLength }, () => l.means("茶", ["coffee", "bag"])) }),
    },
    { rule: "ramp", why: "opens on production", body: base({ first: (l) => l.toZh("我 很 好 。", "I am fine.", ["你"]) }) },
    { rule: "ramp", why: "ends on recognition", body: base({ last: (l) => l.means("茶", ["coffee", "bag"]) }) },
    { rule: "attribution", why: "a graded pick that trains no item", body: base({ middle: (l) => l.pick("Which number comes after one?", "two", ["three", "four"]) }) },
    { rule: "punct", why: "a half-width “!” in a sentence", body: base({ middle: (l) => l.toEn("我 要 茶 !", "I want tea!", ["you"]) }) },
  ];

  it.each(FIXTURES)("$rule — $why", ({ rule, body, meta, mutate }) => {
    const b = build(body, meta);
    mutate?.(b);
    expect(rulesOf(lintLesson(b, ctx))).toEqual([rule]);
  });

  it("has a fixture for every rule", () => {
    // A Record<Rule, …> literal: adding a rule to lint.ts without listing it here is a type error.
    const ALL: Record<Rule, true> = {
      schema: true, reading: true, gloss: true, syntax: true, bank: true, cloze: true, choice: true, simplified: true, "new-words": true,
      order: true, level: true, unused: true, glyph: true, focus: true, length: true, ramp: true, attribution: true, punct: true,
    };
    expect(new Set(FIXTURES.map((f) => f.rule))).toEqual(new Set(Object.keys(ALL)));
  });

  it("flags an unvetted polyphone: 會 with no glossary entry", () => {
    const { 會: _hui, ...withoutHui } = GLOSSARY;
    const unvetted = loadContext({ ids: {}, assign: () => 0, glossary: withoutHui });
    const problems: Problem[] = [];
    resolve(unvetted, "會", problems);
    expect(problems.map((p) => p.rule)).toEqual(expect.arrayContaining(["reading", "gloss"]));

    const b = build(base({ middle: (l) => l.means("會", ["tea", "coffee"], "can") }), {}, unvetted);
    expect(rulesOf(lintLesson(b, unvetted))).toContain("reading");

    // The vetted glossary settles it.
    const vetted: Problem[] = [];
    expect(resolve(ctx, "會", vetted)).toMatchObject({ t: "會", p: "huì" });
    expect(vetted).toEqual([]);
  });
});

// ----- 一 and 不 -----

describe("tone change of 一 and 不", () => {
  const toned = (zh: string) =>
    tokenize(ctx, zh, [])
      .filter((t) => t.t === "一" || t.t === "不")
      .map((t) => `${t.p} ${t.z}`);

  it("不 is bú before a fourth tone, bù otherwise", () => {
    expect(toned("我 不 要 。")).toEqual(["bú ㄅㄨˊ"]);
    expect(toned("不 好")).toEqual(["bù ㄅㄨˋ"]);
    expect(toned("不 高")).toEqual(["bù ㄅㄨˋ"]);
  });

  it("一 is yí before a fourth tone (and 個), yì before the others", () => {
    expect(toned("一 次")).toEqual(["yí ㄧˊ"]);
    expect(toned("一 個")).toEqual(["yí ㄧˊ"]);
    expect(toned("一 天")).toEqual(["yì ㄧˋ"]);
    expect(toned("一 元")).toEqual(["yì ㄧˋ"]);
    expect(toned("一 本")).toEqual(["yì ㄧˋ"]);
  });

  it("keeps the citation tone at the end, before punctuation, and with an inline reading", () => {
    expect(toned("我 不 。")).toEqual(["bù ㄅㄨˋ"]);
    expect(toned("不")).toEqual(["bù ㄅㄨˋ"]);
    expect(toned("一")).toEqual(["yī ㄧ"]);
    expect(toned("一 ， 二")).toEqual(["yī ㄧ"]);
    expect(toned("一{yī} 次")).toEqual(["yī ㄧ"]);
  });
});

// ----- the path -----

describe("pathOf", () => {
  const row = (id: number, track: string, ord: number, doneAt: number | null = null, unit = 1): LessonRow => ({
    id, slug: `${track}/l${id}`, track, unit, ord, title: `Lesson ${id}`, focus: null, grammar: null, done_at: doneAt, n: 12,
  });

  it("marks done lessons and takes the earliest unfinished one as next", () => {
    const p = pathOf([
      row(1005, "foundations", 3, 1_700_000_200),
      row(1004, "foundations", 2),
      row(1001, "foundations", 1, 1_700_000_000),
      row(1002, "grammar", 1),
      row(1003, "life", 1, 1_700_000_100),
    ]);
    const byTrack = Object.fromEntries(p.tracks.map((t) => [t.track, t]));
    const { foundations, grammar, life } = byTrack;
    expect(p.tracks.map((t) => t.track)).toEqual(["life", "games", "foundations", "grammar"]);
    expect(foundations).toMatchObject({ track: "foundations", done: 2, total: 3, next: 1004 });
    expect(foundations!.units[0]!.lessons.map((l) => [l.id, l.doneAt])).toEqual([
      [1001, 1_700_000_000],
      [1004, null],
      [1005, 1_700_000_200],
    ]);
    expect(grammar).toMatchObject({ done: 0, total: 1, next: 1002 });
    expect(life).toMatchObject({ done: 1, total: 1, next: null });
    // grammar #1 comes before foundations #2
    expect(p.next).toBe(1002);
  });

  it("breaks ties by track order and puts a later unit after an earlier one", () => {
    expect(pathOf([row(1003, "life", 1), row(1002, "grammar", 1), row(1001, "foundations", 1)]).next).toBe(1003);
    expect(pathOf([row(1004, "games", 1), row(1002, "grammar", 1), row(1001, "foundations", 1)]).next).toBe(1004);
    expect(pathOf([row(1001, "foundations", 1, null, 2), row(1002, "grammar", 5)]).next).toBe(1002);
  });

  it("names units that have a title", () => {
    const p = pathOf([row(1003, "life", 1), row(1010, "life", 10, null, 2), row(1020, "foundations", 1)]);
    const life = p.tracks.find((t) => t.track === "life")!;
    expect(life.units.map((u) => u.title)).toEqual(["Eating and drinking", "Getting around"]);
    expect(p.tracks.find((t) => t.track === "foundations")!.units[0]!.title).toBeNull();
  });

  it("has no next lesson when all are done", () => {
    expect(pathOf([row(1001, "foundations", 1, 1), row(1002, "grammar", 1, 2)]).next).toBeNull();
    expect(pathOf([]).next).toBeNull();
  });
});
