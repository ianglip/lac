// Radicals mode: path order, variant → base mapping, and the invariants every
// drill must hold. The world is built from the committed seed JSON, the same
// rows the worker reads from D1.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { Exercise, Pack, type ItemData } from "../shared/schemas";
import {
  clash,
  distractors,
  drill,
  examplesFor,
  glossOf,
  makeWorld,
  onePack,
  pathSets,
  PER_SET,
  positionText,
  practicePack,
  radicalCard,
  radicalsIn,
  setPack,
  shortGloss,
  variantUse,
  WHERE_LABEL,
  type CharRow,
  type DrillKind,
  type RadRow,
  type World,
} from "../src/worker/modes/radicals";

const seed = <T,>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../data/seed/${name}`, import.meta.url), "utf8")) as T;

type SeedRow = { trad: string; pinyin: string | null; zhuyin: string | null; gloss: string | null; data: ItemData };
type Info = { radical?: number; parts?: Array<{ c: string; role: string }>; etym?: ItemData["etym"] };

// Corrected readings and meanings, applied the way scripts/seed-sql.ts applies them.
type Fix = { pinyin?: string; zhuyin?: string; gloss?: string; senses?: string[] };
const fixes = seed<Record<string, Fix>>("fixes.json");
const fixed = (kind: string, r: SeedRow): SeedRow & { senses?: string[] } => {
  const f = fixes[`${kind}|${r.trad}`];
  if (!f) return r;
  return { ...r, pinyin: f.pinyin ?? r.pinyin, zhuyin: f.zhuyin ?? r.zhuyin, gloss: f.gloss ?? r.gloss, senses: f.senses };
};

function seedWorld(): World {
  const info = seed<Record<string, Info>>("char-info.json");
  const rads = seed<
    Array<{
      n: number;
      radical: string;
      variants: string[];
      strokes: number;
      meaning: string;
      term: string | null;
      pinyin: string;
      zhuyin: string;
      count: number;
      examples: string[];
    }>
  >("radicals.json").map<RadRow>((r) => ({
    id: 20000 + r.n,
    trad: r.radical,
    pinyin: r.pinyin,
    zhuyin: r.zhuyin,
    gloss: r.meaning,
    data: { n: r.n, variants: r.variants, strokes: r.strokes, term: r.term, etym: info[r.radical]?.etym },
  }));
  const rows: CharRow[] = [];
  const have = new Set<string>();
  const push = (kind: CharRow["kind"], list: SeedRow[]) => {
    for (const raw of list) {
      if (have.has(raw.trad)) continue;
      have.add(raw.trad);
      const c = fixed(kind, raw);
      rows.push({
        id: rows.length + 1,
        kind,
        trad: c.trad,
        pinyin: c.pinyin,
        zhuyin: c.zhuyin,
        gloss: c.gloss,
        radical: info[c.trad]?.radical ?? null,
        band: c.data.tocflBand ?? null,
        parts: info[c.trad]?.parts ?? [],
        senses: c.senses,
      });
    }
  };
  push("char", [...seed<SeedRow[]>("chars.json"), ...seed<SeedRow[]>("extra-chars.json")]);
  push("component", [...seed<SeedRow[]>("components.json"), ...seed<SeedRow[]>("extra-components.json")]);
  const shape = seed<Array<{ char: string; components: string[] }>>("decomp.json").flatMap((d) =>
    d.components.map((k) => ({ c: d.char, k })),
  );
  // Word rows as seed-sql.ts writes them: rank comes from word-info.json.
  const wordInfo = seed<Record<string, { rank?: number }>>("word-info.json");
  const words = [
    ...seed<SeedRow[]>("words.json"),
    ...seed<SeedRow[]>("extra-words.json"),
    ...seed<SeedRow[]>("tbcl-words.json"),
  ]
    .filter((x) => [...x.trad].length > 1)
    .map((x) => ({ trad: x.trad, gloss: fixed("word", x).gloss, rank: wordInfo[x.trad]?.rank }));
  return makeWorld(rads, rows, shape, words);
}

const w = seedWorld();
const KINDS: DrillKind[] = ["gm", "mg", "vb", "in", "has", "area"];
const SEEDS = [1, 7, 4242, 99991];
const rad = (c: string) => w.radicals.find((r) => r.c === c)!;
type PickEx = Extract<Exercise, { type: "pick" }>;
const label = (f: PickEx["options"][number]): string => f.glyph?.c ?? f.text ?? f.token?.t ?? "";

describe("path", () => {
  test("covers all 214 radicals once, six to a set", () => {
    expect(w.radicals).toHaveLength(214);
    expect(new Set(w.radicals.map((r) => r.n)).size).toBe(214);
    const sets = pathSets(w);
    expect(sets.flat().map((r) => r.n)).toEqual(w.radicals.map((r) => r.n));
    expect(sets.slice(0, -1).every((s) => s.length === PER_SET)).toBe(true);
    expect(w.radicals.every((r) => r.id === 20000 + r.n)).toBe(true);
  });

  test("is stable: the same data gives the same order", () => {
    expect(seedWorld().radicals.map((r) => r.n)).toEqual(w.radicals.map((r) => r.n));
  });

  test("puts high-yield radicals first", () => {
    const first12 = w.radicals.slice(0, 12).map((r) => r.c);
    for (const c of ["口", "水", "人", "手", "木", "心", "言"]) expect(first12).toContain(c);
    for (let i = 1; i < w.radicals.length; i++) {
      expect(w.radicals[i - 1]!.score).toBeGreaterThanOrEqual(w.radicals[i]!.score);
    }
    // Rare radicals with no characters in the app come last.
    expect(rad("龠").rank).toBeGreaterThan(190);
    expect(rad("水").rank).toBeLessThan(rad("魚").rank);
    // The first five sets — the "30 radicals" split — file over half the characters.
    const covered = w.radicals.slice(0, 30).reduce((n, r) => n + r.count, 0);
    expect(covered / w.total).toBeGreaterThan(0.55);
  });

  test("weights early bands above sheer count", () => {
    // 手 files more characters than 人, but 人's are the ones met first.
    expect(rad("手").count).toBeGreaterThan(rad("人").count);
    expect(rad("人").rank).toBeLessThan(rad("手").rank);
  });

  test("display meanings are unique", () => {
    const names = w.radicals.map((r) => r.meaning.toLowerCase());
    expect(names.every((m) => m.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(214);
  });
});

describe("variants", () => {
  test("map back to their base radical", () => {
    const base = (form: string) => (w.owners.get(form) ?? []).map((n) => w.byN.get(n)!.c);
    expect(base("氵")).toEqual(["水"]);
    expect(base("亻")).toEqual(["人"]);
    expect(base("扌")).toEqual(["手"]);
    expect(base("忄")).toEqual(["心"]);
    expect(base("艹")).toEqual(["艸"]);
    expect(base("辶")).toEqual(["辵"]);
    expect(base("⺮")).toEqual(["竹"]);
    expect(base("⺼")).toEqual(["肉"]);
    // 阝 is two radicals: 阜 on the left, 邑 on the right.
    expect(base("阝").sort()).toEqual(["邑", "阜"].sort());
    // 月 is the moon, and the way 肉 is written inside a character.
    expect(base("月").sort()).toEqual(["月", "肉"].sort());
  });

  test("every form belongs to a real radical and is displayable", () => {
    for (const r of w.radicals) {
      expect(r.match[0]).toBe(r.c);
      for (const v of r.variants) {
        expect(v).not.toBe(r.c);
        expect(v.codePointAt(0)!).toBeLessThanOrEqual(0xffff);
        expect(w.owners.get(v)).toContain(r.n);
      }
    }
  });

  test("characters know which form they carry", () => {
    const of = (t: string) => [...w.chars.values()].flat().find((c) => c.t === t)!;
    expect(of("河").as).toBe("氵");
    expect(of("河").radical).toBe(85);
    expect(of("語").as).toBe("言");
    expect(of("腳").as).toBe("⺼");
    expect(of("想").as).toBe("心");
    expect(of("忙").as).toBe("忄");
  });

  test("variant drills ask the common forms and answer with the base", () => {
    expect(variantUse(w, rad("水")).map((u) => u.shown)).toContain("氵");
    expect(variantUse(w, rad("口"))).toEqual([]);
    for (const [c, shown] of [["水", "氵"], ["人", "亻"], ["手", "扌"], ["辵", "辶"], ["艸", "艹"]] as const) {
      const e = drill(w, rad(c), "vb", 5) as PickEx;
      expect(e.stem?.glyph?.c).toBe(shown);
      expect(e.options[e.answer]!.glyph?.c).toBe(c);
    }
    // 阝 on the left is 阜; the question says which side and offers 邑 too.
    const fu = drill(w, rad("阜"), "vb", 5) as PickEx;
    expect(fu.stem?.sub).toContain("left");
    expect(fu.options.map(label)).toContain("邑");
    expect(fu.options[fu.answer]!.glyph?.c).toBe("阜");
    // 月 inside a character: 肉, with the moon as the trap.
    const rou = drill(w, rad("肉"), "vb", 5) as PickEx;
    expect(rou.stem?.glyph?.c).toBe("月");
    expect(rou.options[rou.answer]!.glyph?.c).toBe("肉");
    expect(rou.options.map(label)).toContain("月");
  });
});

describe("characters", () => {
  const of = (t: string) => [...w.chars.values()].flat().find((c) => c.t === t)!;

  test("carry the seed's corrected Taiwan readings, in pinyin and zhuyin", () => {
    // chars.json holds the first dictionary entry (說 shuì, 鳥 diǎo); fixes.json corrects it.
    for (const [t, p, z] of [
      ["說", "shuō", "ㄕㄨㄛ"],
      ["看", "kàn", "ㄎㄢˋ"],
      ["聽", "tīng", "ㄊㄧㄥ"],
      ["鳥", "niǎo", "ㄋㄧㄠˇ"],
      ["給", "gěi", "ㄍㄟˇ"],
      ["會", "huì", "ㄏㄨㄟˋ"],
      ["累", "lèi", "ㄌㄟˋ"],
      ["行", "xíng", "ㄒㄧㄥˊ"],
      ["校", "xiào", "ㄒㄧㄠˋ"],
      ["地", "dì", "ㄉㄧˋ"],
      ["河", "hé", "ㄏㄜˊ"],
      ["子", "zǐ", "ㄗˇ"],
    ] as const) {
      expect(of(t).p, t).toBe(p);
      expect(of(t).z, t).toBe(z);
    }
    expect(of("嗎").p).toBe("ma");
    expect(of("期").p).toBe("qí"); // Taiwan, not qī
    expect(of("睛").p).toBe("jīng");
    expect(of("樂").p).toBe("lè");
    for (const c of [...w.chars.values()].flat()) expect(c.p, c.t).toBeTruthy();
  });

  test("are glossed by their everyday meaning", () => {
    expect(shortGloss(of("打").gloss)).toMatch(/hit/);
    expect(shortGloss(of("說").gloss)).toMatch(/speak|say/);
    expect(shortGloss(of("校").gloss)).toMatch(/school/);
    expect(shortGloss(of("以").gloss)).not.toMatch(/Israel/);
    expect(shortGloss(of("河").gloss)).toBe("river");
    expect(shortGloss(of("媽").gloss)).toMatch(/mom|mother/);
  });

  test("a gloss that says nothing borrows a sense or the commonest word", () => {
    expect(glossOf({ pinyin: "mā", gloss: "ma", senses: ["mom", "mother"] })).toBe("mom; mother");
    const eg = { trad: "蘋果", gloss: "apple", rank: 900 };
    expect(glossOf({ pinyin: "píng", gloss: "used in 蘋果|苹果[ping2 guo3]", senses: null }, eg)).toBe("(蘋果) apple");
    expect(shortGloss(glossOf({ pinyin: "píng", gloss: "used in 蘋果|苹果[ping2 guo3]" }, eg))).toBe("apple (蘋果)");
    expect(glossOf({ pinyin: "hé", gloss: "river", senses: ["the Yellow River"] }, eg)).toBe("river");
    for (const c of [...w.chars.values()].flat()) {
      expect(shortGloss(c.gloss), c.t).not.toMatch(/^(used in \p{Script=Han}|see )/iu);
    }
  });
});

describe("cards", () => {
  test("carry meaning, forms, position, origin and highlighted examples", () => {
    const card = radicalCard(w, rad("水"));
    expect(Exercise.safeParse(card).success).toBe(true);
    if (card.type !== "radical_card") throw new Error("not a card");
    expect(card.itemIds).toEqual([20085]);
    expect(card.meaning).toBe("water");
    expect(card.variants).toContain("氵");
    expect(card.position).toBe("氵 left · 氺 bottom");
    expect(card.note).toMatch(/water/i);
    expect(card.examples.length).toBeGreaterThanOrEqual(4);
    expect(card.examples.filter((e) => e.as === "氵").length).toBeGreaterThanOrEqual(3);
    expect(card.examples.every((e) => e.char.p && e.char.z && e.char.g)).toBe(true);
  });

  test("examples really are filed under the radical, and cover its forms", () => {
    for (const r of w.radicals) {
      const ex = examplesFor(w, r);
      expect(ex.length).toBeLessThanOrEqual(6);
      expect(new Set(ex.map((c) => c.t)).size).toBe(ex.length);
      for (const c of ex) expect(c.radical).toBe(r.n);
    }
    const heart = examplesFor(w, rad("心")).map((c) => c.as);
    expect(heart).toContain("心");
    expect(heart).toContain("忄");
  });

  test("positions only use known places and forms the radical has", () => {
    const places = Object.values(WHERE_LABEL);
    for (const r of w.radicals) {
      const text = positionText(r);
      if (!text) continue;
      for (const part of text.split(" · ")) {
        const [form, ...where] = part.split(" ");
        expect([r.c, ...r.variants]).toContain(form);
        expect(places).toContain(where.join(" "));
      }
    }
  });
});

describe("drills", () => {
  const all: Array<{ r: World["radicals"][number]; kind: DrillKind; e: PickEx }> = [];
  for (const r of w.radicals) {
    for (const kind of KINDS) {
      for (const s of SEEDS) {
        const e = drill(w, r, kind, s);
        if (e) all.push({ r, kind, e: e as PickEx });
      }
    }
  }

  test("every radical gets glyph ↔ meaning; common ones get every type", () => {
    for (const r of w.radicals) {
      expect(drill(w, r, "gm", 1)).not.toBeNull();
      expect(drill(w, r, "mg", 1)).not.toBeNull();
    }
    for (const c of ["水", "人", "手", "心", "言", "辵", "艸", "糸", "金", "食"]) {
      for (const kind of KINDS) {
        if (kind === "vb" && c === "言") continue; // 言 keeps its shape
        expect(drill(w, rad(c), kind, 3), `${c} ${kind}`).not.toBeNull();
      }
    }
  });

  test("are valid picks that practise the radical's item", () => {
    expect(all.length).toBeGreaterThan(214 * 2 * SEEDS.length);
    for (const { r, e } of all) {
      const parsed = Exercise.safeParse(e);
      expect(parsed.success, e.id).toBe(true);
      expect(e.type).toBe("pick");
      expect(e.itemIds).toEqual([r.id]);
    }
  });

  test("the answer is among the options and no option repeats", () => {
    for (const { e } of all) {
      expect(e.answer).toBeGreaterThanOrEqual(0);
      expect(e.answer).toBeLessThan(e.options.length);
      expect(e.options.length).toBeGreaterThanOrEqual(4);
      const labels = e.options.map(label);
      expect(labels.every((l) => l.length > 0), e.id).toBe(true);
      expect(new Set(labels).size, `${e.id}: ${labels.join(" ")}`).toBe(labels.length);
    }
  });

  test("the right option is the radical asked about", () => {
    for (const { r, kind, e } of all) {
      const right = e.options[e.answer]!;
      if (kind === "gm") expect(right.text).toBe(r.meaning);
      if (kind === "mg" || kind === "vb" || kind === "in") expect(right.glyph?.c).toBe(r.c);
      if (kind === "gm" || kind === "mg") expect(e.stem?.text ?? e.stem?.glyph?.c).toBe(kind === "gm" ? r.c : r.meaning);
    }
  });

  test("wrong options are other radicals, never a look-alike or a synonym", () => {
    const byGlyph = new Map(w.radicals.map((r) => [r.c, r]));
    const byMeaning = new Map(w.radicals.map((r) => [r.meaning, r]));
    for (const { r, kind, e } of all) {
      if (kind === "has" || kind === "area") continue;
      const rads = e.options.map((o) => (kind === "gm" ? byMeaning.get(o.text!) : byGlyph.get(o.glyph!.c)));
      expect(rads.every((x) => x !== undefined), e.id).toBe(true);
      expect(rads.filter((x) => x!.n === r.n)).toHaveLength(1);
      // The radical written the same way is offered on purpose in a variant
      // drill (阝: 阜 or 邑), where options are shown as base forms.
      const twins = kind === "vb" ? new Set(w.owners.get(e.stem!.glyph!.c) ?? []) : new Set<number>();
      for (let i = 0; i < rads.length; i++) {
        for (let j = i + 1; j < rads.length; j++) {
          const [a, b] = [rads[i]!.n, rads[j]!.n];
          if (twins.has(a) && twins.has(b)) continue;
          expect(clash(a, b), `${e.id}: ${rads[i]!.c} with ${rads[j]!.c}`).toBe(false);
        }
      }
    }
  });

  test("the answer lands in every slot, whatever the seed size", () => {
    // Session seeds are random up to 2^31 (randomSeed in lib.ts).
    for (const base of [1, 3_000_017, 2_000_000_011]) {
      const slots = [0, 0, 0, 0];
      for (let k = 0; k < 400; k++) {
        const e = drill(w, w.radicals[k % 60]!, "gm", base + k * 7919) as PickEx;
        slots[e.answer]!++;
      }
      for (const n of slots) expect(n, `seed ${base}: ${slots.join(" ")}`).toBeGreaterThan(60);
    }
  });

  test("explanations only name characters a phone can draw", () => {
    for (const { e } of all) {
      for (const c of [...(e.explain ?? "")]) {
        const cp = c.codePointAt(0)!;
        if (cp < 0x2e80) continue; // Latin, punctuation
        const ok = (cp >= 0x4e00 && cp <= 0x9fff) || /[⺮⺼⻊]/.test(c) || w.owners.has(c);
        expect(ok, `${e.id}: ${c} U+${cp.toString(16)} in "${e.explain}"`).toBe(true);
      }
    }
  });

  test("look-alikes are declared as clashing", () => {
    for (const [a, b] of [["日", "曰"], ["口", "囗"], ["土", "士"], ["月", "肉"], ["阜", "邑"], ["辵", "走"]] as const) {
      expect(clash(rad(a).n, rad(b).n), `${a} ${b}`).toBe(true);
    }
    expect(clash(rad("水").n, rad("火").n)).toBe(false);
    for (const s of SEEDS) {
      const d = distractors(w, rad("日"), 5, s);
      expect(d).toHaveLength(5);
      expect(d.map((x) => x.c)).not.toContain("曰");
      expect(d.map((x) => x.c)).not.toContain("日");
    }
  });

  test("'which radical is this filed under' never offers a radical the character also contains", () => {
    for (const { r, kind, e } of all) {
      if (kind !== "in") continue;
      const ch = e.stem!.glyph!.c;
      const present = radicalsIn(w, ch);
      expect(present.has(r.n), `${ch} shows ${r.c}`).toBe(true);
      for (const [i, o] of e.options.entries()) {
        if (i === e.answer) continue;
        const d = w.radicals.find((x) => x.c === o.glyph!.c)!;
        expect(present.has(d.n), `${ch} also contains ${d.c}`).toBe(false);
      }
    }
    // 語 is 言 + 吾, and 吾 holds 口: 口 must not be a wrong answer.
    expect(radicalsIn(w, "語").has(rad("口").n)).toBe(true);
  });

  test("'which character has it' has exactly one character with the radical", () => {
    const filed = new Map([...w.chars.values()].flat().map((c) => [c.t, c]));
    for (const { r, kind, e } of all) {
      if (kind !== "has") continue;
      expect(e.options).toHaveLength(4);
      for (const [i, o] of e.options.entries()) {
        const ch = filed.get(o.glyph!.c)!;
        expect(ch, o.glyph!.c).toBeDefined();
        if (i === e.answer) {
          expect(ch.radical).toBe(r.n);
          expect(ch.as).toBeDefined();
        } else {
          expect(ch.radical).not.toBe(r.n);
          expect(radicalsIn(w, ch.t).has(r.n), `${ch.t} contains ${r.c}`).toBe(false);
        }
      }
    }
  });

  test("'what is it about' uses a character whose radical carries the meaning", () => {
    const filed = new Map([...w.chars.values()].flat().map((c) => [c.t, c]));
    let n = 0;
    for (const { r, kind, e } of all) {
      if (kind !== "area") continue;
      n++;
      const ch = filed.get(e.stem!.glyph!.c)!;
      expect(ch.radical).toBe(r.n);
      expect(ch.semantic).toBe(true);
      expect(e.stem!.highlight).toBe(true);
      expect(new Set(e.options.map((o) => o.text)).size).toBe(4);
      expect(e.explain).toContain(r.c);
    }
    expect(n).toBeGreaterThan(40 * SEEDS.length);
  });
});

describe("packs", () => {
  test("a set teaches its six radicals, then drills them", () => {
    const pack = setPack(w, 0, 11)!;
    expect(Pack.safeParse(pack).success).toBe(true);
    expect(pack.kind).toBe("drill");
    const ids = pathSets(w)[0]!.map((r) => r.id);
    const cards = pack.exercises.filter((e) => e.type === "radical_card");
    expect(cards.map((e) => e.itemIds[0])).toEqual(ids);
    // Each card comes before any drill on its radical.
    for (const id of ids) {
      const card = pack.exercises.findIndex((e) => e.type === "radical_card" && e.itemIds[0] === id);
      const first = pack.exercises.findIndex((e) => e.type === "pick" && e.itemIds[0] === id);
      expect(card).toBeLessThan(first);
    }
    for (const id of ids) {
      expect(pack.exercises.filter((e) => e.type === "pick" && e.itemIds[0] === id).length).toBeGreaterThanOrEqual(4);
    }
    expect(new Set(pack.exercises.map((e) => e.id)).size).toBe(pack.exercises.length);
    expect(pack.exercises.every((e) => ids.includes(e.itemIds[0]!))).toBe(true);
  });

  test("every set builds, with and without cards", () => {
    const sets = pathSets(w);
    sets.forEach((set, i) => {
      const pack = setPack(w, i, 3)!;
      expect(Pack.safeParse(pack).success, `set ${i}`).toBe(true);
      const quiz = setPack(w, i, 3, { cards: false })!;
      expect(quiz.exercises.some((e) => e.type === "radical_card")).toBe(false);
      expect(quiz.exercises.length).toBeGreaterThanOrEqual(set.length * 2);
    });
    expect(setPack(w, sets.length, 3)).toBeNull();
  });

  test("the same seed gives the same pack; another seed reshuffles", () => {
    expect(setPack(w, 2, 77)).toEqual(setPack(w, 2, 77));
    expect(setPack(w, 2, 77)).not.toEqual(setPack(w, 2, 78));
  });

  test("single-radical and practice packs", () => {
    const one = onePack(w, 85, 5)!;
    expect(Pack.safeParse(one).success).toBe(true);
    expect(one.exercises[0]!.type).toBe("radical_card");
    expect(one.exercises.length).toBeGreaterThanOrEqual(6);
    expect(onePack(w, 999, 5)).toBeNull();

    const practice = practicePack(w, [85, 9, 30, 64], 5)!;
    expect(Pack.safeParse(practice).success).toBe(true);
    expect(practice.exercises).toHaveLength(8);
    expect(practice.exercises.every((e) => e.type === "pick")).toBe(true);
    expect(practicePack(w, [], 5)).toBeNull();
  });
});

test("shortGloss trims dictionary glosses", () => {
  expect(shortGloss("river (CL:條|条[tiao2],道[dao4])")).toBe("river");
  expect(shortGloss("(third-person singular) (since the early 20th century, usu. male) he; him; his")).toBe("he; him");
  expect(shortGloss("surname Wang; king")).toBe("king");
  expect(shortGloss("(equivalent to 的 as possessive particle)")).toBe("equivalent to 的 as possessive particle");
  expect(shortGloss("classifier for birds and certain animals, one of a pair, some utensils")).toBe(
    "classifier for birds and certain animals",
  );
  expect(shortGloss("bay; gulf; to moor", /\bgulf\b/)).toBe("bay; gulf");
  expect(shortGloss(null)).toBe("");
});
