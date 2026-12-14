// Origins: the learning path and the drill builders, run over the real seed.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { Exercise, type Forms } from "../shared/schemas";
import {
  affinity,
  buildDrill,
  buildMixedExercises,
  buildPath,
  buildSetExercises,
  charUsage,
  commonReading,
  distractors,
  DRILL_KINDS,
  firstSentence,
  pathSets,
  SET_SIZE,
  shortMeaning,
  shuffle,
  stageOf,
  toOriginChar,
  type OriginChar,
  type WordRow,
} from "../src/worker/modes/origins";

// ----- the seed, shaped like the rows the worker reads from D1 -----
const SEED = path.join(import.meta.dirname, "..", "data", "seed");
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
type SeedRow = { trad: string; pinyin: string | null; zhuyin: string | null; gloss: string; data: Record<string, unknown> };
const lock = read<Record<string, number>>("ids.lock.json");
const charInfo = read<Record<string, Record<string, unknown>>>("char-info.json");
const wordInfo = read<Record<string, { rank?: number }>>("word-info.json");
const glyphs = read<Array<{ char: string; form: keyof Forms; n: number }>>("glyphs.json");
const radicals = read<Array<{ radical: string; pinyin: string; zhuyin: string | null; meaning: string }>>("radicals.json");

const words: WordRow[] = [...read<SeedRow[]>("words.json"), ...read<SeedRow[]>("extra-words.json"), ...read<SeedRow[]>("tbcl-words.json")].map(
  (w) => ({
    trad: w.trad,
    pinyin: w.pinyin,
    zhuyin: w.zhuyin,
    gloss: w.gloss,
    rank: wordInfo[w.trad]?.rank ?? (w.data.rank as number | undefined) ?? null,
  }),
);
const usage = charUsage(words);
const radicalRow = new Map(radicals.map((r) => [r.radical, { pinyin: r.pinyin, zhuyin: r.zhuyin, gloss: r.meaning }]));
const chars: OriginChar[] = [...read<SeedRow[]>("chars.json"), ...read<SeedRow[]>("extra-chars.json")].map((c) => {
  const i = charInfo[c.trad] ?? {};
  const data = { ...c.data, radical: i.radical, strokes: i.strokes, simp: i.simp, etym: i.etym, parts: i.parts };
  return toOriginChar(
    { id: lock[`char|${c.trad}`]!, kind: "char", trad: c.trad, pinyin: c.pinyin, zhuyin: c.zhuyin, gloss: c.gloss, data: JSON.stringify(data) },
    usage.get(c.trad),
    radicalRow.get(c.trad),
  );
});
const byChar = new Map(chars.map((c) => [c.c, c]));
const lookup = (c: string) => byChar.get(c);
const stages = buildPath(chars);
const sets = pathSets(stages);

/** Images on record per character and form, from the glyph list itself. */
const onRecord = new Map<string, number>();
for (const g of glyphs) {
  const key = `${g.char}|${g.form}`;
  onRecord.set(key, Math.max(onRecord.get(key) ?? 0, g.n + 1));
}

type Pick = Extract<Exercise, { type: "pick" }>;
const isPick = (e: Exercise): e is Pick => e.type === "pick";
const faceKey = (f: Pick["options"][number]): string =>
  f.glyph ? `${f.glyph.form}:${f.glyph.c}` : `text:${f.text ?? f.token?.t}`;

describe("the path", () => {
  test("only characters with an oracle form and an origin on record", () => {
    const all = sets.flatMap((s) => s.chars);
    expect(all.length).toBeGreaterThan(500);
    for (const ch of all) {
      expect(ch.forms.oracle, ch.c).toBeGreaterThan(0);
      expect(ch.hint, ch.c).not.toBe("");
      expect(ch.meaning, ch.c).not.toBe("");
      expect(ch.kind).toBe("char");
    }
    // …and every such character is on it, once.
    expect(new Set(all.map((c) => c.c)).size).toBe(all.length);
    expect(all.length).toBe(chars.filter((c) => stageOf(c) !== null).length);
    expect(chars.filter((c) => c.forms.oracle === 0).every((c) => stageOf(c) === null)).toBe(true);
  });

  test("the seed's form counts match the glyph images on record", () => {
    for (const ch of sets.flatMap((s) => s.chars)) {
      for (const form of ["oracle", "bronze", "seal", "clerical"] as const) {
        expect(onRecord.get(`${ch.c}|${form}`) ?? 0, `${ch.c} ${form}`).toBe(ch.forms[form]);
      }
    }
  });

  test("stages run pictures → combined pictures → meaning + sound", () => {
    expect(stages.map((s) => s.key)).toEqual(["pictograph", "ideograph", "phonosemantic"]);
    for (const stage of stages) {
      expect(stage.sets.length).toBeGreaterThan(10);
      for (const set of stage.sets) {
        expect(set.stage).toBe(stage.key);
        for (const ch of set.chars) expect(stageOf(ch), ch.c).toBe(stage.key);
      }
    }
    // A typed character sits in its own stage; the few untyped ones go by whether they have parts.
    for (const ch of sets.flatMap((s) => s.chars)) {
      if (ch.type !== "other") expect(stageOf(ch)).toBe(ch.type);
      else expect(stageOf(ch)).toBe(ch.parts.length === 0 ? "pictograph" : "ideograph");
    }
    expect(stageOf(byChar.get("人")!)).toBe("pictograph");
    expect(stageOf(byChar.get("休")!)).toBe("ideograph");
    expect(stageOf(byChar.get("問")!)).toBe("phonosemantic");
    expect(stageOf(byChar.get("一")!)).toBe("pictograph"); // a sign, no parts
  });

  test("commonest first inside each stage", () => {
    for (const stage of stages) {
      const ranks = stage.sets.flatMap((s) => s.chars).map((c) => c.rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
    expect(stages[0]!.sets[0]!.chars.map((c) => c.c)).toContain("人");
  });

  test("sets of about six, with stable unique ids", () => {
    for (const stage of stages) {
      stage.sets.forEach((set, i) => {
        expect(set.id).toBe(`${stage.key}-${i + 1}`);
        expect(set.n).toBe(i + 1);
        expect(set.chars.length).toBeGreaterThanOrEqual(SET_SIZE / 2);
        expect(set.chars.length).toBeLessThan(SET_SIZE + SET_SIZE / 2);
        if (i < stage.sets.length - 2) expect(set.chars.length).toBe(SET_SIZE);
      });
    }
    expect(new Set(sets.map((s) => s.id)).size).toBe(sets.length);
  });

  test("a short tail joins the set before it", () => {
    const some = chars.filter((c) => stageOf(c) === "pictograph").slice(0, 14);
    const [p] = buildPath(some);
    expect(p!.sets.map((s) => s.chars.length)).toEqual([6, 8]); // 6 + 6 + 2 → the 2 join the second set
    const [q] = buildPath(some.slice(0, 9));
    expect(q!.sets.map((s) => s.chars.length)).toEqual([6, 3]);
  });
});

describe("readings and meanings", () => {
  test("a character read another way in the word list takes that reading", () => {
    expect(byChar.get("上")!.p).toBe("shàng"); // its own row says shǎng
    expect(byChar.get("上")!.meaning).toMatch(/up/);
    expect(byChar.get("聽")!.p).toBe("tīng");
    expect(byChar.get("會")!.p).toBe("huì");
    expect(byChar.get("從")!.p).toBe("cóng");
  });

  test("a character that is also a radical takes the radical's reading and meaning", () => {
    expect(byChar.get("鳥")).toMatchObject({ p: "niǎo", meaning: "bird" });
    expect(byChar.get("石")).toMatchObject({ p: "shí", meaning: "stone" });
    expect(byChar.get("馬")).toMatchObject({ p: "mǎ", meaning: "horse" });
  });

  test("the character's own reading stands unless the word list clearly disagrees", () => {
    const u = { rank: 1, readings: new Map([["a", { weight: 1 }], ["b", { weight: 1.5 }]]) };
    expect(commonReading("a", u)).toMatchObject({ p: "a", kept: true }); // not twice as common
    u.readings.set("b", { weight: 2.5 });
    expect(commonReading("a", u)).toMatchObject({ p: "b", kept: false });
    expect(commonReading("a", undefined)).toMatchObject({ p: "a", kept: true });
  });

  test("no meaning on the path is dictionary apparatus", () => {
    for (const ch of sets.flatMap((s) => s.chars)) {
      expect(ch.meaning, ch.c).not.toMatch(/^(used in|variant of|see |abbr\.|surname)/i);
      expect(ch.meaning, ch.c).not.toMatch(/\[|\||\($/);
      expect(ch.meaning.length, ch.c).toBeLessThanOrEqual(48);
    }
  });

  test("shortMeaning tidies glosses and skips useless ones", () => {
    expect(shortMeaning("used in 上聲|上声[shang3 sheng1]", "(bound form) up; upper; above; previous")).toBe("up, upper");
    expect(shortMeaning("mountain; hill (CL:座[zuo4])")).toBe("mountain, hill");
    expect(shortMeaning("euphemistic variant of 屄[bi1]", null)).toMatch(/variant of/); // nothing better: caller falls back
    expect(shortMeaning(null, undefined)).toBe("");
    expect(firstSentence('Pictograph of a horse. The rest.')).toBe("Pictograph of a horse.");
    expect(firstSentence("No full stop")).toBe("No full stop");
  });
});

describe("the shuffle", () => {
  test("is deterministic and reaches every position", () => {
    expect(shuffle([1, 2, 3, 4, 5], 42)).toEqual(shuffle([1, 2, 3, 4, 5], 42));
    const at = [0, 0, 0, 0];
    for (let seed = 1_000_000_000; seed < 1_000_000_400; seed++) at[shuffle(["a", "b", "c", "d"], seed).indexOf("a")]!++;
    for (const n of at) expect(n).toBeGreaterThan(60); // 100 each if uniform
  });
});

describe("distractors", () => {
  test("never the target, never a duplicate, never the same meaning", () => {
    const pool = stages[0]!.sets.flatMap((s) => s.chars);
    for (const target of pool.slice(0, 60)) {
      const wrong = distractors(target, pool, 3, 7);
      expect(wrong).toHaveLength(3);
      expect(wrong.map((w) => w.c)).not.toContain(target.c);
      expect(new Set(wrong.map((w) => w.c)).size).toBe(3);
      expect(new Set([target.meaning, ...wrong.map((w) => w.meaning)]).size).toBe(4);
    }
  });

  test("look-alikes come first: shared parts and radical outrank strangers", () => {
    const xiu = byChar.get("休")!; // person + tree
    const lin = byChar.get("林")!; // tree + tree
    const far = byChar.get("學")!;
    expect(affinity(xiu, lin)).toBeGreaterThan(affinity(xiu, far));
    const mates = stages[1]!.sets[0]!.chars;
    const picked = distractors(mates[0]!, stages[1]!.sets.flatMap((s) => s.chars), 3, 3, { mates });
    expect(picked.some((p) => mates.includes(p))).toBe(true); // set-mates are preferred
  });

  test("same seed, same choice", () => {
    const pool = stages[2]!.sets.flatMap((s) => s.chars);
    const pick = (seed: number) => distractors(pool[0]!, pool, 3, seed).map((c) => c.c);
    expect(pick(11)).toEqual(pick(11));
  });
});

/** What every drill must satisfy, whichever way round it asks. */
function checkDrill(ex: Pick, target: OriginChar, stagePool: Set<string>): void {
  expect(() => Exercise.parse(ex)).not.toThrow();
  expect(ex.itemIds).toEqual([target.id]);
  expect(ex.options).toHaveLength(4);
  expect(ex.answer).toBeGreaterThanOrEqual(0);
  expect(ex.answer).toBeLessThan(ex.options.length);
  // no duplicate options
  expect(new Set(ex.options.map(faceKey)).size, ex.id).toBe(ex.options.length);
  // the answer is the target, and it is among the options exactly once
  const right = ex.options[ex.answer]!;
  if (right.glyph) expect(right.glyph.c).toBe(target.c);
  else expect(right.text).toBe(target.meaning);
  expect(ex.options.filter((o) => (o.glyph ? o.glyph.c === target.c : o.text === target.meaning))).toHaveLength(1);
  // every ancient glyph face points at an image that exists
  for (const face of [ex.stem, ...ex.options]) {
    if (!face?.glyph || face.glyph.form === "modern") continue;
    const ch = byChar.get(face.glyph.c)!;
    expect(face.glyph.n, `${ex.id} ${face.glyph.c}`).toBeLessThan(ch.forms[face.glyph.form]);
    expect(face.glyph.n).toBeLessThan(onRecord.get(`${face.glyph.c}|${face.glyph.form}`) ?? 0);
  }
  // wrong answers come from the same stage
  for (const o of ex.options) if (o.glyph) expect(stagePool.has(o.glyph.c), `${ex.id} ${o.glyph.c}`).toBe(true);
  expect(ex.explain).toContain(target.c);
}

describe("drills", () => {
  test("each kind asks the right way round", () => {
    const pool = stages[0]!.sets.flatMap((s) => s.chars);
    const ren = byChar.get("人")!;
    const o2m = buildDrill("o2m", ren, pool, 5, { idPrefix: "t" }) as Pick;
    expect(o2m.stem?.glyph).toMatchObject({ c: "人", form: "oracle" });
    expect(o2m.options.every((o) => o.glyph?.form === "modern")).toBe(true);
    const m2o = buildDrill("m2o", ren, pool, 5, { idPrefix: "t" }) as Pick;
    expect(m2o.stem?.token?.t).toBe("人");
    expect(m2o.options.every((o) => o.glyph?.form === "oracle")).toBe(true);
    const o2g = buildDrill("o2g", ren, pool, 5, { idPrefix: "t" }) as Pick;
    expect(o2g.stem?.glyph).toMatchObject({ c: "人", form: "oracle" });
    expect(o2g.options.every((o) => typeof o.text === "string" && !o.glyph)).toBe(true);
    // An oracle stem never names the character it shows.
    expect(JSON.stringify(o2m.stem)).not.toContain("person");
    expect(o2g.stem?.token).toBeUndefined();
  });

  test("invariants hold for every character on the path, every kind", () => {
    for (const stage of stages) {
      const pool = stage.sets.flatMap((s) => s.chars);
      const names = new Set(pool.map((c) => c.c));
      pool.forEach((target, i) => {
        for (const kind of DRILL_KINDS) {
          const ex = buildDrill(kind, target, pool, 1000 + i, { idPrefix: "t", variants: i % 2 === 0 });
          expect(ex, `${kind} ${target.c}`).not.toBeNull();
          checkDrill(ex as Pick, target, names);
        }
      });
    }
  });

  test("no drill without an oracle form or without enough wrong answers", () => {
    const noOracle = chars.find((c) => c.forms.oracle === 0)!;
    expect(buildDrill("o2m", noOracle, stages[0]!.sets[0]!.chars, 1)).toBeNull();
    const ren = byChar.get("人")!;
    expect(buildDrill("o2m", ren, [ren, byChar.get("大")!], 1)).toBeNull();
  });
});

describe("a set's session", () => {
  test("a card for every character, then three drills each", () => {
    for (const set of [stages[0]!.sets[0]!, stages[1]!.sets[3]!, stages[2]!.sets.at(-1)!]) {
      const exercises = buildSetExercises(set, stages, 99, lookup);
      for (const e of exercises) expect(() => Exercise.parse(e)).not.toThrow();
      const cards = exercises.filter((e) => e.type === "etym_card");
      const picks = exercises.filter(isPick);
      expect(cards.map((c) => (c as { char: string }).char)).toEqual(set.chars.map((c) => c.c));
      expect(picks).toHaveLength(set.chars.length * 3);
      expect(new Set(exercises.map((e) => e.id)).size).toBe(exercises.length);
      const pool = new Set(stages.find((s) => s.key === set.stage)!.sets.flatMap((s) => s.chars.map((c) => c.c)));
      for (const ch of set.chars) {
        const mine = picks.filter((p) => p.itemIds[0] === ch.id);
        expect(mine.map((p) => p.id.split(":")[2]).sort()).toEqual(["m2o", "o2g", "o2m"]);
        for (const p of mine) checkDrill(p, ch, pool);
        // taught before it is asked
        const cardAt = exercises.findIndex((e) => e.type === "etym_card" && e.char === ch.c);
        expect(cardAt).toBeLessThan(exercises.findIndex((e) => isPick(e) && e.itemIds[0] === ch.id));
      }
    }
  });

  test("cards carry the attested origin, the forms and the simplified form", () => {
    const set = sets.find((s) => s.chars.some((c) => c.c === "來"))!;
    const card = buildSetExercises(set, stages, 1, lookup).find((e) => e.type === "etym_card" && e.char === "來");
    expect(card).toMatchObject({
      type: "etym_card",
      storyKind: "attested",
      story: byChar.get("來")!.hint,
      simp: "来",
      etymType: "pictograph",
      itemIds: [lock["char|來"]],
    });
    expect((card as { forms: Forms }).forms.oracle).toBeGreaterThan(0);
    const xiu = sets.find((s) => s.chars.some((c) => c.c === "休"))!;
    const xiuCard = buildSetExercises(xiu, stages, 1, lookup).find((e) => e.type === "etym_card" && e.char === "休") as {
      components: Array<{ c: string; role: string; gloss: string }>;
    };
    expect(xiuCard.components.map((c) => c.c)).toEqual(["亻", "木"]);
    expect(xiuCard.components.every((c) => c.role === "iconic")).toBe(true);
  });

  test("a deleted character is left out of its set", () => {
    const set = stages[0]!.sets[0]!;
    const gone = set.chars[1]!;
    const exercises = buildSetExercises(set, stages, 5, lookup, new Set([gone.id]));
    expect(exercises.some((e) => e.itemIds.includes(gone.id))).toBe(false);
    expect(JSON.stringify(exercises.filter(isPick).map((p) => p.options))).not.toContain(`"c":"${gone.c}"`);
  });

  test("answers are spread over the positions", () => {
    const at = [0, 0, 0, 0];
    for (let seed = 0; seed < 40; seed++) {
      for (const p of buildSetExercises(stages[0]!.sets[2]!, stages, 123_456_789 + seed * 1000, lookup).filter(isPick)) at[p.answer]!++;
    }
    const total = at.reduce((a, b) => a + b, 0);
    for (const n of at) expect(n / total).toBeGreaterThan(0.15);
  });

  test("the mixed drill asks one question per character, with a variant that exists", () => {
    const targets = [...stages[0]!.sets[0]!.chars, ...stages[1]!.sets[0]!.chars, ...stages[2]!.sets[0]!.chars];
    const exercises = buildMixedExercises(targets, stages, 77).filter(isPick);
    expect(exercises).toHaveLength(targets.length);
    expect(new Set(exercises.map((e) => e.id)).size).toBe(exercises.length);
    exercises.forEach((ex, i) => {
      const target = targets[i]!;
      const pool = new Set(stages.find((s) => s.key === stageOf(target))!.sets.flatMap((s) => s.chars.map((c) => c.c)));
      checkDrill(ex, target, pool);
    });
    expect(new Set(exercises.map((e) => e.id.split(":")[3])).size).toBe(3); // all three kinds appear
  });
});
