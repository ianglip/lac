// Build + Bridge: family derivation, one-to-many grouping and the invariants every
// generated drill must hold — checked on a hand-made lexicon and on the whole seed.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { Pack, type Exercise, type PickFace } from "../shared/schemas";
import {
  BRIDGE_ROWS,
  NO_MASTERY,
  bridgeWordExercises,
  bridgeWordPick,
  buildCatalog,
  charExercise,
  conversionExercises,
  familyExercises,
  liveMembers,
  lookalikes,
  multiExercises,
  nextUp,
  noteText,
  overview,
  packFor,
  plain,
  rhyme,
  rivalChars,
  rivalWords,
  saidLikePick,
  shortGloss,
  tally,
  toSimpPick,
  toTradPick,
  wordExercise,
  type Catalog,
  type CharIn,
  type LinkIn,
  type Mastery,
  type PackKind,
  type Source,
  type WordIn,
} from "../src/worker/modes/build";

// ---------------------------------------------------------------- the seed, as the database holds it

const SEED = path.join(import.meta.dirname, "..", "data", "seed");
const read = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
type Row = { trad: string; pinyin: string | null; zhuyin: string | null; gloss: string; data?: Record<string, unknown> };
type Info = { simp?: string; strokes?: number; parts?: Array<{ c: string; role: string }> };

/** The rows scripts/seed-sql.ts writes, straight from the seed files. */
function seedSource(): Source {
  const lock = read<Record<string, number>>("ids.lock.json");
  const info = read<Record<string, Info>>("char-info.json");
  const wordInfo = read<Record<string, Record<string, unknown>>>("word-info.json");
  const radicals = read<Array<{ radical: string; meaning: string; variants: string[] }>>("radicals.json");
  const variantOf = new Map<string, string>();
  for (const r of radicals) for (const v of r.variants) if (!variantOf.has(v)) variantOf.set(v, r.radical);

  const chars: CharIn[] = [];
  const idOf = new Map<string, number>();
  const add = (kind: "char" | "component", r: Row) => {
    const id = lock[`${kind}|${r.trad}`];
    if (id === undefined || idOf.has(r.trad)) return;
    idOf.set(r.trad, id);
    const i = info[r.trad] ?? {};
    chars.push({
      id,
      kind,
      trad: r.trad,
      pinyin: r.pinyin || null,
      zhuyin: r.zhuyin,
      gloss: r.gloss,
      simp: i.simp ?? null,
      strokes: i.strokes ?? null,
      variantOf: variantOf.get(r.trad) ?? null,
    });
  };
  for (const r of [...read<Row[]>("chars.json"), ...read<Row[]>("extra-chars.json")]) add("char", r);
  for (const r of [...read<Row[]>("components.json"), ...read<Row[]>("extra-components.json")]) add("component", r);

  const shape = new Map(read<Array<{ char: string; components: string[] }>>("decomp.json").map((d) => [d.char, d.components]));
  const links: LinkIn[] = [];
  for (const [ch, id] of idOf) {
    const parts = info[ch]?.parts ?? [];
    const roleOf = new Map(parts.map((p) => [p.c, p.role]));
    const used = new Set<number>();
    (shape.get(ch) ?? parts.map((p) => p.c)).forEach((comp, position) => {
      const cid = idOf.get(comp);
      if (!cid || cid === id || used.has(cid)) return;
      used.add(cid);
      links.push({ char: id, comp: cid, role: roleOf.get(comp) ?? null, position });
    });
  }

  const words: WordIn[] = [];
  const seen = new Set<string>();
  const addWord = (r: Row, extra: Record<string, unknown> = {}) => {
    const id = lock[`word|${r.trad}`];
    if (id === undefined || seen.has(r.trad)) return;
    seen.add(r.trad);
    const d = { ...(r.data ?? {}), ...extra } as { simp?: string; tbcl?: number; rank?: number; senses?: string[] };
    words.push({
      id,
      trad: r.trad,
      pinyin: r.pinyin,
      zhuyin: r.zhuyin,
      gloss: r.gloss,
      simp: d.simp ?? null,
      tbcl: d.tbcl ?? null,
      rank: d.rank ?? null,
      senses: d.senses ?? null,
    });
  };
  for (const r of [...read<Row[]>("words.json"), ...read<Row[]>("extra-words.json")]) addWord(r, wordInfo[r.trad]);
  for (const r of read<Row[]>("tbcl-words.json")) addWord(r);

  return { chars, links, words, radicals: radicals.map((r) => ({ trad: r.radical, gloss: r.meaning })), bridge: BRIDGE_ROWS };
}

const cat: Catalog = buildCatalog(seedSource());
const SEEDS = [1, 77, 4242];

// ---------------------------------------------------------------- helpers

const faceText = (f: PickFace | undefined): string => f?.glyph?.c ?? f?.token?.t ?? f?.text ?? "";
type Pick = Extract<Exercise, { type: "pick" }>;
type Build = Extract<Exercise, { type: "build_char" }>;
const isPick = (e: Exercise | null | undefined): e is Pick => e?.type === "pick";
const isBuild = (e: Exercise | null | undefined): e is Build => e?.type === "build_char";
const simpOf = (t: string): string => cat.chars.get(t)?.simp ?? t;
const rootOf = (t: string): string => cat.chars.get(t)?.root ?? t;

/** Every pick: the answer is one of 2–6 distinct options. */
function expectSoundPick(e: Pick): void {
  const texts = e.options.map(faceText);
  expect(texts.length, e.id).toBeGreaterThanOrEqual(2);
  expect(texts.length, e.id).toBeLessThanOrEqual(6);
  expect(new Set(texts).size, `${e.id}: ${texts.join(" ")}`).toBe(texts.length);
  expect(texts.every((t) => t !== ""), e.id).toBe(true);
  expect(e.answer, e.id).toBeGreaterThanOrEqual(0);
  expect(e.answer, e.id).toBeLessThan(texts.length);
}
const parsePack = (exercises: Exercise[]) => Pack.parse({ version: 1, kind: "drill", title: "t", exercises });

// ---------------------------------------------------------------- small pure pieces

describe("readings and glosses", () => {
  test("plain strips tones and keeps ü apart from u", () => {
    expect(plain("qǐng")).toBe("qing");
    expect(plain("nǚ")).toBe("nv");
    expect(plain("lù")).toBe("lu");
    expect(plain("Tái wān")).toBe("tai wan");
    expect(plain(null)).toBe("");
  });
  test("rhyme compares what is left after the initial", () => {
    expect(rhyme("qing")).toBe("ing");
    expect(rhyme("jing")).toBe(rhyme("qing"));
    expect(rhyme("ying")).toBe("ing");
    expect(rhyme("yang")).toBe(rhyme("xiang"));
    expect(rhyme("wang")).toBe(rhyme("huang"));
    expect(rhyme("ju")).toBe(rhyme("yu"));
    expect(rhyme("lu")).not.toBe(rhyme("lv"));
    expect(rhyme("cai")).not.toBe(rhyme("qing"));
  });
  test("shortGloss keeps the first sense and drops dictionary cross-references", () => {
    expect(shortGloss("you (informal, as opposed to courteous 您[nin2])")).toBe("you");
    expect(shortGloss("variant of 隻|只[zhi1]")).toBe("variant of 隻");
    expect(shortGloss("(bound form) root; stem")).toBe("root");
    expect(shortGloss("(prefix) can")).toBe("can");
    expect(shortGloss("a (large) bell (CL:架[jia4])")).toBe("a (large) bell");
    expect(shortGloss(null)).toBe("");
  });
  test("noteText reads the 简化字总表 shape notes", () => {
    expect(noteText("杨右旁")).toBe("the right side of 杨");
    expect(noteText("勞上旁")).toBe("the top of 勞");
  });
});

// ---------------------------------------------------------------- a hand-made lexicon

const tiny = (() => {
  const c = (id: number, trad: string, pinyin: string, gloss: string, more: Partial<CharIn> = {}): CharIn => ({
    id,
    kind: "char",
    trad,
    pinyin,
    zhuyin: null,
    gloss,
    strokes: 8,
    ...more,
  });
  const chars: CharIn[] = [
    c(1, "青", "qīng", "green"),
    c(2, "請", "qǐng", "to ask", { simp: "请" }),
    c(3, "清", "qīng", "clear"),
    c(4, "情", "qíng", "feeling"),
    c(5, "晴", "qíng", "sunny"),
    c(6, "猜", "cāi", "to guess"),
    c(7, "言", "yán", "words"),
    c(8, "日", "rì", "sun"),
    c(9, "河", "hé", "river"),
    c(10, "海", "hǎi", "sea"),
    c(11, "洗", "xǐ", "to wash"),
    c(12, "可", "kě", "can"),
    c(13, "每", "měi", "every"),
    c(14, "先", "xiān", "first"),
    c(15, "發", "fā", "to send out", { simp: "发" }),
    c(16, "髮", "fǎ", "hair", { simp: "发" }),
    c(17, "後", "hòu", "behind", { simp: "后" }),
    c(18, "后", "hòu", "empress"),
    c(19, "裡", "lǐ", "inside", { simp: "里" }),
    c(20, "裏", "lǐ", "variant of 裡|里[li3]", { simp: "里" }),
    c(21, "里", "lǐ", "li (unit)"),
    { id: 30, kind: "component", trad: "氵", pinyin: "shuǐ", zhuyin: null, gloss: '"water" radical in Chinese characters', strokes: 3, variantOf: "水" },
    { id: 31, kind: "component", trad: "忄", pinyin: "xīn", zhuyin: null, gloss: "Kangxi radical 61 (心) as a vertical side element", strokes: 3, variantOf: "心" },
    { id: 32, kind: "component", trad: "犭", pinyin: "quǎn", zhuyin: null, gloss: "dog radical form", strokes: 3 },
  ];
  const l = (char: number, comp: number, role: string | null, position: number): LinkIn => ({ char, comp, role, position });
  const links: LinkIn[] = [
    l(2, 7, "semantic", 0), l(2, 1, "phonetic", 1),
    l(3, 30, "semantic", 0), l(3, 1, "phonetic", 1),
    l(4, 31, "semantic", 0), l(4, 1, "phonetic", 1),
    l(5, 8, "semantic", 0), l(5, 1, "phonetic", 1),
    l(6, 32, "semantic", 0), l(6, 1, "phonetic", 1),
    l(9, 30, "semantic", 0), l(9, 12, "phonetic", 1),
    l(10, 30, "semantic", 0), l(10, 13, "phonetic", 1),
    l(11, 30, "semantic", 0), l(11, 14, "phonetic", 1),
  ];
  const w = (id: number, trad: string, simp: string | null, rank: number, gloss: string, pinyin = "x"): WordIn => ({
    id, trad, pinyin, zhuyin: null, gloss, simp, tbcl: 1, rank,
  });
  const words: WordIn[] = [
    w(100, "發現", "发现", 10, "to discover", "fā xiàn"),
    w(101, "頭髮", "头发", 20, "hair", "tóu fǎ"),
    w(102, "然後", "然后", 5, "then", "rán hòu"),
    w(103, "皇后", null, 900, "empress", "huáng hòu"),
    w(104, "這裡", "这里", 7, "here", "zhè lǐ"),
    w(105, "這裏", "这里", 800, "variant of 這裡", "zhè lǐ"),
    w(106, "公里", null, 60, "kilometer", "gōng lǐ"),
    w(107, "哪裡", "哪里", 9, "where", "nǎ lǐ"),
  ];
  return buildCatalog({
    chars,
    links,
    words,
    radicals: [{ trad: "水", gloss: "water" }, { trad: "心", gloss: "heart" }],
    bridge: [],
  });
})();

describe("family derivation (hand-made lexicon)", () => {
  test("a sound family is every character that takes the part for its sound, commonest first", () => {
    const qing = tiny.sound.find((f) => f.key === "青")!;
    expect(new Set(qing.members)).toEqual(new Set(["請", "清", "情", "晴", "猜"]));
    expect(qing.role).toBe("phonetic");
  });
  test("members whose sound has drifted stay in the family but are not 'regular'", () => {
    const qing = tiny.sound.find((f) => f.key === "青")!;
    expect(new Set(qing.regular)).toEqual(new Set(["請", "清", "情", "晴"]));
    expect(qing.regular).not.toContain("猜");
  });
  test("a meaning family groups by the meaning part, and needs four members", () => {
    expect(tiny.meaning.map((f) => f.key)).toEqual(["氵"]);
    expect(new Set(tiny.meaning[0]!.members)).toEqual(new Set(["清", "河", "海", "洗"]));
    expect(tiny.sound.some((f) => f.key === "可")).toBe(false); // one member is not a family
  });
  test("a positional form takes its radical's meaning", () => {
    expect(tiny.chars.get("氵")!.g).toBe("water");
    expect(tiny.chars.get("忄")!.g).toBe("heart");
  });
});

describe("one-to-many grouping (hand-made lexicon)", () => {
  const group = (simp: string) => tiny.multi.find((g) => g.simp === simp)!;
  test("characters sharing a simplified form are grouped, one that is its own simplified form included", () => {
    expect(new Set(group("发").members.map((m) => m.t))).toEqual(new Set(["發", "髮"]));
    expect(new Set(group("后").members.map((m) => m.t))).toEqual(new Set(["後", "后"]));
    expect(new Set(group("里").members.map((m) => m.t))).toEqual(new Set(["裡", "裏", "里"]));
    expect(tiny.multi).toHaveLength(3);
  });
  test("each member keeps the words that tell it apart", () => {
    const fa = group("发");
    expect(fa.drillable).toBe(true);
    expect(fa.members.find((m) => m.t === "發")!.words.map((w) => w.t)).toEqual(["發現"]);
    expect(fa.members.find((m) => m.t === "髮")!.words.map((w) => w.t)).toEqual(["頭髮"]);
    expect(fa.members.find((m) => m.t === "髮")!.rivals).toEqual(["發"]);
  });
  test("interchangeable forms are never set against each other", () => {
    const li = group("里");
    const of = (t: string) => li.members.find((m) => m.t === t)!;
    expect(of("裏").variantOf).toBe("裡");
    expect(of("裡").rivals).toEqual(["里"]);
    // 這裡 is also spelled 這裏 in the lexicon, so it cannot tell 裡 from 裏; 哪裡 can.
    expect(of("裡").words.map((w) => w.t)).toEqual(["哪裡"]);
    expect(of("裏").words).toEqual([]);
    expect(liveMembers(li).map((m) => m.t).sort()).toEqual(["裡", "里"].sort());
  });
  test("the drill opens with a card and every pick has exactly one real word", () => {
    const ex = multiExercises(tiny, group("发"), 3);
    expect(ex[0]!.type).toBe("pattern_card");
    const picks = ex.filter(isPick);
    expect(picks.length).toBe(2);
    for (const p of picks) {
      expectSoundPick(p);
      expect(p.options.map(faceText).filter((t) => tiny.wordOf.has(t))).toEqual([faceText(p.options[p.answer])]);
    }
    parsePack(ex);
  });
});

// ---------------------------------------------------------------- the whole seed

describe("the seed's families", () => {
  test("青 gives its sound to 請 清 情 晴", () => {
    const qing = cat.sound.find((f) => f.key === "青")!;
    for (const m of ["請", "清", "情", "晴"]) {
      expect(qing.members).toContain(m);
      expect(qing.regular).toContain(m);
    }
    expect(qing.members).toContain("猜");
    expect(qing.regular).not.toContain("猜");
  });
  test("every member really carries the key in that role, and families are ordered by how common they are", () => {
    for (const fam of [...cat.sound, ...cat.meaning]) {
      for (const m of fam.members) {
        expect(cat.chars.get(m)!.parts.some((p) => p.c === fam.key && p.role === fam.role), `${fam.key} ${m}`).toBe(true);
      }
      const ranks = fam.members.map((m) => cat.chars.get(m)!.rank);
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    }
    for (const list of [cat.sound, cat.meaning]) {
      const ranks = list.map((f) => f.rank);
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    }
    expect(cat.sound.length).toBeGreaterThan(100);
    expect(cat.meaning.find((f) => f.key === "氵")!.members).toEqual(expect.arrayContaining(["河", "海", "洗"]));
  });
});

describe("build_char — characters", () => {
  test("媽 is 女 (meaning) + 馬 (sound)", () => {
    const ex = charExercise(cat, "媽", 1);
    expect(isBuild(ex)).toBe(true);
    if (!isBuild(ex)) return;
    expect(ex.parts.map((p) => `${p.c}:${p.role}`)).toEqual(["女:semantic", "馬:phonetic"]);
    expect(ex.itemIds).toEqual([cat.chars.get("媽")!.id]);
    expect(ex.target.t).toBe("媽");
  });
  test("every character in the pool: the right tiles are in the bank and no other tile is valid", () => {
    let built = 0;
    for (const t of cat.compose) {
      for (const seed of SEEDS) {
        const ex = charExercise(cat, t, seed);
        if (!ex) continue;
        if (!isBuild(ex)) throw new Error("not a build_char");
        built++;
        const ch = cat.chars.get(t)!;
        const right = ex.parts.map((p) => p.c);
        expect(right, t).toEqual(ch.parts.map((p) => p.c));
        for (const c of right) expect(ex.bank, t).toContain(c);
        expect(new Set(ex.bank).size, `${t}: ${ex.bank.join("")}`).toBe(ex.bank.length);
        expect(ex.bank.length, t).toBeGreaterThanOrEqual(right.length + 2);
        // No tile is another shape of a right tile (氵 for 水), and no tile completes a character
        // that the clue (meaning + reading) would also fit.
        const wrong = ex.bank.filter((c) => !right.includes(c));
        for (const d of wrong) expect(right.map(rootOf), `${t}: ${d}`).not.toContain(rootOf(d));
        expect(rivalChars(cat, ch, ex.bank), `${t}: ${ex.bank.join("")}`).toEqual([]);
        expect(ex.clue).not.toMatch(/[㐀-鿿]/);
      }
    }
    expect(built).toBeGreaterThan(cat.compose.length * 2.9); // nearly every character, every seed
  });
  test("the pool is meaning + sound characters, commonest first", () => {
    const ranks = cat.compose.map((t) => cat.chars.get(t)!.rank);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    for (const t of cat.compose) {
      const roles = cat.chars.get(t)!.parts.map((p) => p.role);
      expect(roles, t).toContain("semantic");
      expect(roles, t).toContain("phonetic");
    }
    expect(cat.compose.length).toBeGreaterThan(1000);
  });
});

describe("build_char — words", () => {
  test("電 + 腦 = 電腦", () => {
    const ex = wordExercise(cat, cat.wordOf.get("電腦")!, 5);
    expect(isBuild(ex)).toBe(true);
    if (!isBuild(ex)) return;
    expect(ex.level).toBe("word");
    expect(ex.parts.map((p) => p.c)).toEqual(["電", "腦"]);
    expect(ex.bank).toEqual(expect.arrayContaining(["電", "腦"]));
  });
  test("every word in the pool: its characters are in the bank and the tiles spell no rival word", () => {
    let built = 0;
    for (const w of cat.wordBuild) {
      for (const seed of SEEDS) {
        const ex = wordExercise(cat, w, seed);
        if (!ex) continue;
        if (!isBuild(ex)) throw new Error("not a build_char");
        built++;
        const cs = [...w.t];
        expect(ex.parts.map((p) => p.c)).toEqual(cs);
        const left = [...ex.bank];
        for (const c of cs) {
          const i = left.indexOf(c);
          expect(i, `${w.t}: ${ex.bank.join("")}`).toBeGreaterThanOrEqual(0);
          left.splice(i, 1);
        }
        expect(left.length, w.t).toBeGreaterThanOrEqual(1);
        expect(new Set(left).size, w.t).toBe(left.length);
        for (const d of left) expect(cs.map(simpOf), `${w.t}: ${d}`).not.toContain(simpOf(d)); // no variant of a right tile
        expect(rivalWords(cat, w, ex.bank, false), `${w.t}: ${ex.bank.join("")}`).toEqual([]);
        expect(ex.itemIds).toEqual([w.id]);
      }
    }
    expect(built).toBeGreaterThan(cat.wordBuild.length * 2.9);
  });
  test("the pool is common words made of simple characters, lowest level and rank first", () => {
    expect(cat.wordBuild.length).toBeGreaterThan(300);
    for (let i = 1; i < cat.wordBuild.length; i++) {
      const a = cat.wordBuild[i - 1]!;
      const b = cat.wordBuild[i]!;
      expect(a.tbcl < b.tbcl || (a.tbcl === b.tbcl && a.rank <= b.rank), `${a.t} before ${b.t}`).toBe(true);
    }
    for (const w of cat.wordBuild) for (const c of w.t) expect(cat.chars.get(c)!.strokes, w.t).toBeLessThanOrEqual(14);
  });
});

describe("family drills", () => {
  test("'said like' picks: only the answer carries the key or rhymes with it", () => {
    let n = 0;
    for (const fam of cat.sound) {
      const kr = rhyme(cat.chars.get(fam.key)!.plain);
      for (const m of fam.regular.slice(0, 6)) {
        const ex = saidLikePick(cat, fam, m, 9);
        if (!ex) continue;
        if (!isPick(ex)) throw new Error("not a pick");
        n++;
        expectSoundPick(ex);
        expect(faceText(ex.options[ex.answer])).toBe(m);
        ex.options.forEach((o, i) => {
          if (i === ex.answer) return;
          const d = cat.chars.get(faceText(o))!;
          expect(rhyme(d.plain), `${fam.key}: ${d.t}`).not.toBe(kr);
          expect(d.parts.map((p) => p.c), `${fam.key}: ${d.t}`).not.toContain(fam.key);
          expect(fam.members, `${fam.key}: ${d.t}`).not.toContain(d.t);
        });
      }
    }
    expect(n).toBeGreaterThan(300);
  });
  test("every family drill is a valid pack whose picks have one right answer", () => {
    for (const fam of [...cat.sound, ...cat.meaning]) {
      const ex = familyExercises(cat, fam, 11);
      expect(ex.length, fam.key).toBeGreaterThanOrEqual(3);
      expect(new Set(ex.map((e) => e.id)).size, fam.key).toBe(ex.length);
      parsePack(ex);
      for (const e of ex) {
        expect(e.itemIds.length, e.id).toBe(1);
        expect(fam.members.map((m) => cat.chars.get(m)!.id), e.id).toContain(e.itemIds[0]);
        if (!isPick(e)) continue;
        expectSoundPick(e);
        if (!e.id.includes(":part:")) continue;
        // "Which part gives X its sound / meaning?": exactly one option is a part in that role.
        const m = cat.chars.get(faceText(e.stem))!;
        const role = e.id.startsWith("fam:phonetic") ? "phonetic" : "semantic";
        const keyed = m.parts.filter((p) => p.role === role).map((p) => p.c);
        expect(keyed, e.id).toEqual([faceText(e.options[e.answer])]);
        const roots = e.options.map((o) => rootOf(faceText(o)));
        expect(new Set(roots).size, e.id).toBe(roots.length);
      }
    }
  });
});

describe("bridge — conversions", () => {
  test("the list is the usable 简化字总表 conversions, the ones that unlock most first", () => {
    expect(cat.conversions.length).toBeGreaterThan(130);
    expect(cat.conversions.slice(0, 3).map((c) => `${c.simp}→${c.trad}`)).toEqual(["讠→訁", "贝→貝", "纟→糹"]);
    const uses = cat.conversions.map((c) => c.uses);
    expect([...uses].sort((a, b) => b - a)).toEqual(uses);
    for (const c of cat.conversions) {
      expect(c.examples.length, c.simp).toBeGreaterThanOrEqual(1);
      for (const e of c.examples) expect(simpOf(e), `${c.simp}: ${e}`).not.toBe(e);
    }
  });
  test("simplified → traditional: exactly one option is written that way in simplified", () => {
    let n = 0;
    for (const ch of cat.charList) {
      if (ch.simp === ch.t) continue;
      for (const seed of SEEDS) {
        const ex = toTradPick(cat, ch.t, null, seed);
        if (!ex) continue;
        if (!isPick(ex)) throw new Error("not a pick");
        n++;
        expectSoundPick(ex);
        expect(faceText(ex.stem)).toBe(ch.simp);
        expect(faceText(ex.options[ex.answer])).toBe(ch.t);
        const texts = ex.options.map(faceText);
        expect(texts.filter((t) => simpOf(t) === ch.simp || t === ch.simp), `${ch.t}: ${texts.join(" ")}`).toEqual([ch.t]);
      }
    }
    expect(n).toBeGreaterThan(2500);
  });
  test("traditional → simplified: the answer is its simplified form and no option repeats it", () => {
    let n = 0;
    for (const ch of cat.charList) {
      if (ch.simp === ch.t) continue;
      const ex = toSimpPick(cat, ch.t, null, 3);
      if (!ex) continue;
      if (!isPick(ex)) throw new Error("not a pick");
      n++;
      expectSoundPick(ex);
      expect(faceText(ex.stem)).toBe(ch.t);
      expect(faceText(ex.options[ex.answer])).toBe(ch.simp);
      expect(ex.options.map(faceText)).not.toContain(ch.t);
    }
    expect(n).toBeGreaterThan(900);
  });
  test("every conversion drills as a card with example pairs, then picks", () => {
    for (const conv of cat.conversions) {
      const ex = conversionExercises(cat, conv, 21);
      const card = ex[0]!;
      expect(card.type, conv.simp).toBe("pattern_card");
      if (card.type !== "pattern_card") continue;
      expect(card.itemIds).toEqual([conv.id]);
      expect(card.examples.length).toBeGreaterThanOrEqual(1);
      for (const s of card.examples) expect(s.en, conv.simp).toMatch(/^.+ → .+/u);
      const picks = ex.slice(1);
      expect(picks.length, conv.simp).toBeGreaterThanOrEqual(1);
      expect(picks.length, conv.simp).toBeLessThanOrEqual(3);
      expect(new Set(ex.map((e) => e.id)).size, conv.simp).toBe(ex.length);
      for (const p of picks) {
        expect(isPick(p)).toBe(true);
        if (isPick(p)) expectSoundPick(p);
        expect(p.itemIds, p.id).toContain(conv.id);
      }
      parsePack(ex);
    }
  });
  test("a shape a font cannot draw is described, never shown", () => {
    const yang = cat.conversions.find((c) => c.trad === "昜")!;
    const ex = conversionExercises(cat, yang, 2);
    const card = ex[0]!;
    if (card.type !== "pattern_card") throw new Error("no card");
    expect(card.title).toBe("the right side of 杨 → 昜");
    const shown = ex.map(({ id: _id, ...rest }) => rest); // ids are never displayed
    expect(JSON.stringify(shown)).not.toContain(yang.simp);
  });
});

describe("bridge — words", () => {
  test("the pool is the words whose traditional form differs, lowest level and rank first", () => {
    expect(cat.bridgeWords.length).toBeGreaterThan(4000);
    expect(cat.bridgeWords.slice(0, 3).map((w) => w.t)).toEqual(["個", "這", "我們"]);
    for (const w of cat.bridgeWords) expect(w.simp).not.toBe(w.t);
  });
  test("pick: exactly one option is a real word, and none is another reading of the simplified form", () => {
    let n = 0;
    for (const w of cat.bridgeWords.slice(0, 1500)) {
      const ex = bridgeWordPick(cat, w, 8);
      if (!ex) continue;
      if (!isPick(ex)) throw new Error("not a pick");
      n++;
      expectSoundPick(ex);
      expect(faceText(ex.stem)).toBe(w.simp);
      expect(faceText(ex.options[ex.answer])).toBe(w.t);
      const simp = [...w.simp];
      ex.options.forEach((o, i) => {
        if (i === ex.answer) return;
        const text = faceText(o);
        expect(cat.wordOf.has(text), `${w.t}: ${text}`).toBe(false);
        // Spelled with the other side of a one-to-many case, it would also read as the stem.
        expect([...text].map(simpOf).join(""), `${w.t}: ${text}`).not.toBe(simp.join(""));
      });
    }
    expect(n).toBeGreaterThan(1300);
  });
  test("assemble: the characters are in the bank and no wrong tile shares a simplified form with them", () => {
    let n = 0;
    for (const w of cat.bridgeWords.slice(0, 1500)) {
      const ex = wordExercise(cat, w, 8, true);
      if (!ex) continue;
      if (!isBuild(ex)) throw new Error("not a build_char");
      n++;
      const cs = [...w.t];
      const left = [...ex.bank];
      for (const c of cs) {
        const i = left.indexOf(c);
        expect(i, w.t).toBeGreaterThanOrEqual(0);
        left.splice(i, 1);
      }
      for (const d of left) {
        expect(cs.map(simpOf), `${w.t}: ${d}`).not.toContain(simpOf(d));
        expect([...w.simp], `${w.t}: ${d}`).not.toContain(d); // a simplified form is never a wrong tile
      }
      expect(rivalWords(cat, w, ex.bank, true), w.t).toEqual([]);
      expect(ex.clue.startsWith(w.simp)).toBe(true);
    }
    expect(n).toBeGreaterThan(1000);
  });
  test("a batch mixes picking and assembling and attributes each to its word", () => {
    const batch = cat.bridgeWords.slice(0, 10);
    const ex = bridgeWordExercises(cat, batch, 4);
    expect(ex.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ex.map((e) => e.type))).toEqual(new Set(["pick", "build_char"]));
    const ids = new Set(batch.map((w) => w.id));
    for (const e of ex) expect(ids.has(e.itemIds[0]!)).toBe(true);
    parsePack(ex);
  });
});

describe("bridge — one simplified, several traditional (seed)", () => {
  const group = (simp: string) => cat.multi.find((g) => g.simp === simp)!;
  test("发 后 里 are grouped from the characters' simplified forms", () => {
    expect(new Set(group("发").members.map((m) => m.t))).toEqual(new Set(["發", "髮"]));
    expect(new Set(group("后").members.map((m) => m.t))).toEqual(new Set(["後", "后"]));
    expect(group("里").members.map((m) => m.t)).toEqual(expect.arrayContaining(["裡", "里"]));
    for (const s of ["发", "后", "里"]) expect(group(s).drillable, s).toBe(true);
  });
  test("every group is a real one-to-many case and drillable ones come first", () => {
    expect(cat.multi.length).toBeGreaterThan(30);
    for (const g of cat.multi) {
      expect(g.members.length, g.simp).toBeGreaterThanOrEqual(2);
      for (const m of g.members) expect(simpOf(m.t), g.simp).toBe(g.simp);
    }
    const flags = cat.multi.map((g) => g.drillable);
    expect(flags.indexOf(false)).toBe(flags.lastIndexOf(true) + 1);
  });
  test("every pick has exactly one real word among spellings of the same simplified word", () => {
    let n = 0;
    for (const g of cat.multi.filter((x) => x.drillable)) {
      const ex = multiExercises(cat, g, 6);
      expect(ex[0]!.type, g.simp).toBe("pattern_card");
      parsePack(ex);
      for (const p of ex.filter(isPick)) {
        n++;
        expectSoundPick(p);
        const texts = p.options.map(faceText);
        expect(texts.filter((t) => cat.wordOf.has(t)), `${g.simp}: ${texts.join(" ")}`).toEqual([faceText(p.options[p.answer])]);
        for (const t of texts) expect([...t].map(simpOf).join(""), `${g.simp}: ${t}`).toBe(faceText(p.stem));
      }
    }
    expect(n).toBeGreaterThan(60);
  });
});

describe("progress and what comes next", () => {
  const mastery = (seen: number[], known: number[], skipped: number[] = []): Mastery => ({
    state: new Map<number, 1 | 2>([...seen.map((id): [number, 1] => [id, 1]), ...known.map((id): [number, 2] => [id, 2])]),
    skipped: new Set(skipped),
  });
  test("tally counts met and known", () => {
    expect(tally([1, 2, 3, 4], mastery([1], [2]))).toEqual({ total: 4, seen: 2, known: 1 });
  });
  test("next up: never met first, then still learning; known and skipped are left out", () => {
    const list = [1, 2, 3, 4, 5, 6];
    const id = (x: number) => x;
    expect(nextUp(list, id, NO_MASTERY, 3)).toEqual([1, 2, 3]);
    expect(nextUp(list, id, mastery([1, 3], [2], [4]), 3)).toEqual([5, 6, 1]);
    expect(nextUp(list, id, mastery([], [1, 2, 3, 4, 5, 6]), 2, 0)).toEqual([1, 2]); // all known: another lap
    expect(nextUp([], id, NO_MASTERY, 3)).toEqual([]);
  });
  test("the overview counts every section and names what comes next", () => {
    const fresh = overview(cat, NO_MASTERY);
    expect(fresh.build.compose.total).toBe(cat.compose.length);
    expect(fresh.build.compose.next).toEqual(cat.compose.slice(0, 8));
    expect(fresh.bridge.conversions.total).toBe(cat.conversions.length);
    expect(fresh.bridge.conversions.known).toBe(0);
    expect(fresh.bridge.words.total).toBe(cat.bridgeWords.length);
    expect(fresh.bridge.multi.total).toBe(cat.multi.filter((g) => g.drillable).length);

    const first = cat.conversions[0]!;
    const word = cat.bridgeWords[0]!;
    const after = overview(cat, mastery([cat.conversions[1]!.id], [first.id, word.id]));
    expect(after.bridge.conversions.known).toBe(1);
    expect(after.bridge.conversions.seen).toBe(2);
    expect(after.bridge.conversions.all[0]!.state).toBe(2);
    expect(after.bridge.conversions.next).not.toContain(first.simp);
    expect(after.bridge.words.known).toBe(1);
    expect(after.bridge.words.next).not.toContain(word.t);
  });
  test("every kind of pack is valid, non-empty and attributed", () => {
    const requests: Array<[PackKind, string | undefined]> = [
      ["compose", undefined],
      ["words", undefined],
      ["sound", "青"],
      ["meaning", "氵"],
      ["conv", undefined],
      ["conv", "贝"],
      ["bwords", undefined],
      ["multi", undefined],
      ["multi", "发"],
    ];
    for (const [kind, key] of requests) {
      const made = packFor(cat, NO_MASTERY, kind, key, 99)!;
      expect(made.exercises.length, kind).toBeGreaterThanOrEqual(3);
      expect(new Set(made.exercises.map((e) => e.id)).size, kind).toBe(made.exercises.length);
      for (const e of made.exercises) expect(e.itemIds.length, e.id).toBeGreaterThanOrEqual(1);
      parsePack(made.exercises);
    }
    expect(packFor(cat, NO_MASTERY, "sound", "not a family", 1)).toBeNull();
  });
  test("look-alikes never include the character itself and stay drawable", () => {
    for (const t of ["買", "們", "說", "發"]) {
      const near = lookalikes(cat, t).map((c) => c.t);
      expect(near).not.toContain(t);
      expect(near.length).toBeGreaterThanOrEqual(8);
    }
    expect(lookalikes(cat, "買").map((c) => c.t)).toContain("賣");
  });
});
