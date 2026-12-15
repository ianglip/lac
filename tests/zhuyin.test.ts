import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { pinyinToZhuyin } from "../shared/pinyin";
import { Exercise, Pack } from "../shared/schemas";
import {
  bufferBackspace,
  bufferInput,
  bufferText,
  checkZhuyin,
  confusedWith,
  emptyBuffer,
  keyForZhuyin,
  keysForZhuyin,
  nearMissSyllables,
  normalizeZhuyin,
  parseZhuyinSyllable,
  splitZhuyin,
  sprintPassed,
  symbolsOf,
  ZHUYIN,
  ZHUYIN_GROUPS,
  ZHUYIN_KEY_ROWS,
  ZHUYIN_SPRINT,
  ZHUYIN_TONES,
  zhuyinForKey,
  zhuyinIds,
  zhuyinItemId,
  zhuyinSymbol,
  zhuyinSyllableToPinyin,
  zhuyinToPinyin,
} from "../shared/zhuyin";
import {
  groupDrill,
  keysDrill,
  mixDrill,
  naivePinyin,
  naiveZhuyin,
  nearMissWords,
  ruleDrill,
  RULES,
  sprintDeck,
  sprintGrade,
  toneDrill,
  toPool,
  typeDrill,
  wordDrill,
  type WordRow,
} from "../src/worker/modes/zhuyin";

const seedFile = <T>(name: string): T =>
  JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "data", "seed", name), "utf8")) as T;

type SeedWord = { trad: string; pinyin: string; zhuyin: string | null; gloss: string };
type Fix = Partial<Pick<SeedWord, "pinyin" | "zhuyin" | "gloss">>;

/** The words the app drills: TBCL level 1–2 from the seed, by level then frequency rank —
 *  with data/seed/fixes.json applied, as scripts/seed-sql.ts does for the database. */
function seedRows(): WordRow[] {
  const info = seedFile<Record<string, { tbcl?: number; rank?: number }>>("word-info.json");
  const fixes = fs.existsSync(path.join(import.meta.dirname, "..", "data", "seed", "fixes.json"))
    ? seedFile<Record<string, Fix>>("fixes.json")
    : {};
  const fix = (w: SeedWord): SeedWord => {
    const f = fixes[`word|${w.trad}`];
    return f ? { ...w, pinyin: f.pinyin ?? w.pinyin, zhuyin: f.zhuyin ?? w.zhuyin, gloss: f.gloss ?? w.gloss } : w;
  };
  const words = [...seedFile<SeedWord[]>("words.json"), ...seedFile<SeedWord[]>("tbcl-words.json")].map(fix);
  const level = (w: SeedWord) => info[w.trad]?.tbcl ?? 9;
  const rank = (w: SeedWord) => info[w.trad]?.rank ?? 999_999;
  return words
    .filter((w) => level(w) <= 2)
    .sort((a, b) => level(a) - level(b) || rank(a) - rank(b))
    .map((w, i) => ({ id: i + 1, trad: w.trad, pinyin: w.pinyin, zhuyin: w.zhuyin, gloss: w.gloss }));
}

const pool = toPool(seedRows());
const SEEDS = [1, 2, 3, 7, 42, 1234, 99_999, 2_000_000_001];

describe("the 大千 keyboard", () => {
  test("37 symbols, each on its own key, in ten groups", () => {
    expect(ZHUYIN).toHaveLength(37);
    expect(new Set(ZHUYIN.map((z) => z.s)).size).toBe(37);
    const keys = [...ZHUYIN.map((z) => z.key), ...ZHUYIN_TONES.map((t) => t.key)];
    expect(new Set(keys).size).toBe(keys.length);
    expect(ZHUYIN_GROUPS.flatMap((g) => [...g.title])).toEqual(ZHUYIN.map((z) => z.s));
  });

  test("key → symbol → key round-trips for every symbol and tone mark", () => {
    for (const z of ZHUYIN) {
      expect(zhuyinForKey(z.key)).toBe(z.s);
      expect(zhuyinForKey(z.key.toUpperCase())).toBe(z.s);
      expect(keyForZhuyin(z.s)).toBe(z.key);
    }
    for (const t of ZHUYIN_TONES) {
      expect(keyForZhuyin(t.mark)).toBe(t.key);
      if (t.mark) expect(zhuyinForKey(t.key)).toBe(t.mark);
    }
    expect(keyForZhuyin("")).toBe(" "); // first tone is the space bar
    expect(zhuyinForKey("=")).toBeUndefined();
  });

  test("every key of the four rows types something, and nothing is left off the board", () => {
    const board = ZHUYIN_KEY_ROWS.flat();
    expect(board).toHaveLength(41);
    for (const k of board) expect(zhuyinForKey(k)).toBeTruthy();
    expect(new Set(board.map((k) => zhuyinForKey(k))).size).toBe(41); // 37 symbols + 4 tone marks
  });

  test("the keystrokes for a word end each syllable with its tone key", () => {
    expect(keysForZhuyin("ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toEqual(["v", "u", ",", "4", "v", "u", ",", "7"]);
    expect(keysForZhuyin("ㄊㄚ")).toEqual(["w", "8", " "]);
    for (const w of pool.slice(0, 200)) {
      const typed = keysForZhuyin(w.z).reduce((b, k) => bufferInput(b, k === " " ? " " : zhuyinForKey(k)!), emptyBuffer());
      expect(bufferText(typed)).toBe(w.z);
    }
  });

  test("item ids follow the lock file", () => {
    const lock = seedFile<Record<string, number>>("ids.lock.json");
    for (const z of ZHUYIN) expect(zhuyinItemId(z.s)).toBe(lock[`zhuyin|${z.s}`]);
    expect(zhuyinItemId("x")).toBeUndefined();
    expect(zhuyinIds("ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toEqual([21014, 21022, 21028]);
    expect(symbolsOf("ㄨㄛˇ ˙ㄇㄣ")).toEqual(["ㄨ", "ㄛ", "ㄇ", "ㄣ"]);
  });
});

describe("syllables", () => {
  test("parse: initial, medial, final in order, then the tone", () => {
    expect(parseZhuyinSyllable("ㄒㄧㄝˋ")).toEqual({ initial: "ㄒ", medial: "ㄧ", final: "ㄝ", tone: 4 });
    expect(parseZhuyinSyllable("ㄕ")).toEqual({ initial: "ㄕ", medial: "", final: "", tone: 1 });
    expect(parseZhuyinSyllable("˙ㄇㄚ")?.tone).toBe(5);
    expect(parseZhuyinSyllable("ㄇㄚ˙")?.tone).toBe(5);
    expect(parseZhuyinSyllable("ㄧㄒㄝ")).toBeNull(); // wrong order
    expect(parseZhuyinSyllable("ㄅㄆ")).toBeNull(); // two initials
    expect(parseZhuyinSyllable("ˋㄕ")).toBeNull(); // tone in front
    expect(parseZhuyinSyllable("˙ㄇㄚˋ")).toBeNull(); // two tones
    expect(parseZhuyinSyllable("ˋ")).toBeNull();
    expect(parseZhuyinSyllable("ma")).toBeNull();
  });

  test("split: spaces are optional, the neutral dot sticks to its syllable", () => {
    expect(splitZhuyin("ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toEqual(["ㄒㄧㄝˋ", "˙ㄒㄧㄝ"]);
    expect(splitZhuyin("ㄒㄧㄝˋ˙ㄒㄧㄝ")).toEqual(["ㄒㄧㄝˋ", "˙ㄒㄧㄝ"]);
    expect(splitZhuyin("ㄒㄧㄝˋㄒㄧㄝ˙")).toEqual(["ㄒㄧㄝˋ", "˙ㄒㄧㄝ"]);
    expect(splitZhuyin("ㄇㄚ˙ㄇㄚ")).toEqual(["ㄇㄚ", "˙ㄇㄚ"]); // unspaced: the dot leads, as in the data
    expect(splitZhuyin("ㄇㄚ˙ ㄇㄚ")).toEqual(["˙ㄇㄚ", "ㄇㄚ"]); // spaced: it trails the syllable it touches
    expect(splitZhuyin("ㄊㄚㄇㄣ")).toEqual(["ㄊㄚ", "ㄇㄣ"]);
    expect(splitZhuyin("  ㄨㄛˇ   ˙ㄇㄣ ")).toEqual(["ㄨㄛˇ", "˙ㄇㄣ"]);
    expect(normalizeZhuyin("ㄎㄜˇㄧˇ")).toBe("ㄎㄜˇ ㄧˇ");
    expect(splitZhuyin("")).toEqual([]);
  });

  test("split is the identity on every reading in the pool", () => {
    expect(pool.length).toBeGreaterThan(300);
    for (const w of pool) expect(normalizeZhuyin(w.z)).toBe(w.z);
  });
});

describe("answer checking", () => {
  const ok = (given: string, answer: string) => checkZhuyin(given, answer).correct;

  test("spacing does not matter", () => {
    expect(ok("ㄨㄛˇ ˙ㄇㄣ", "ㄨㄛˇ ˙ㄇㄣ")).toBe(true);
    expect(ok("ㄨㄛˇ˙ㄇㄣ", "ㄨㄛˇ ˙ㄇㄣ")).toBe(true);
    expect(ok(" ㄊㄚ  ㄇㄣ ", "ㄊㄚㄇㄣ")).toBe(true);
    expect(ok("ㄎㄜˇㄧˇ", "ㄎㄜˇ ㄧˇ")).toBe(true);
  });

  test("the neutral dot may sit in front or behind", () => {
    expect(ok("ㄒㄧㄝˋ ㄒㄧㄝ˙", "ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toBe(true);
    expect(ok("ㄒㄧㄝˋ ˙ㄒㄧㄝ", "ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toBe(true);
    expect(ok("ㄇㄚ˙", "˙ㄇㄚ")).toBe(true);
    expect(ok("ㄒㄧㄝˋ ㄒㄧㄝ", "ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toBe(false); // dot left out = first tone
    expect(ok("˙ㄒㄧㄝ ㄒㄧㄝˋ", "ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toBe(false); // dot on the wrong syllable
  });

  test("the tone goes after the syllable, and has to be the right one", () => {
    expect(ok("ㄕˋ", "ㄕˋ")).toBe(true);
    expect(ok("ˋㄕ", "ㄕˋ")).toBe(false);
    expect(ok("ㄕ", "ㄕˋ")).toBe(false);
    expect(ok("ㄕˊ", "ㄕˋ")).toBe(false);
    expect(ok("ㄊㄚ", "ㄊㄚ")).toBe(true); // first tone: no mark
    expect(ok("ㄊㄚˉ", "ㄊㄚ")).toBe(true); // an explicit first-tone mark is fine
  });

  test("symbols and their order matter; junk never passes", () => {
    expect(ok("ㄧㄒㄝˋ", "ㄒㄧㄝˋ")).toBe(false);
    expect(ok("ㄒㄝˋ", "ㄒㄧㄝˋ")).toBe(false);
    expect(ok("ㄒㄧㄝˋ ㄒㄧㄝˋ", "ㄒㄧㄝˋ")).toBe(false);
    expect(ok("", "ㄕˋ")).toBe(false);
    expect(ok("shi", "ㄕˋ")).toBe(false);
    expect(ok("ㄕˋx", "ㄕˋ")).toBe(false);
  });

  test("feedback is per syllable: what was wrong, the symbols or the tone", () => {
    const r = checkZhuyin("ㄒㄧㄝˊ ˙ㄒㄧㄚ ㄅ", "ㄒㄧㄝˋ ˙ㄒㄧㄝ");
    expect(r.correct).toBe(false);
    expect(r.syllables).toEqual([
      { expected: "ㄒㄧㄝˋ", given: "ㄒㄧㄝˊ", ok: false, bodyOk: true, toneOk: false },
      { expected: "˙ㄒㄧㄝ", given: "˙ㄒㄧㄚ", ok: false, bodyOk: false, toneOk: true },
      { expected: null, given: "ㄅ", ok: false, bodyOk: false, toneOk: false },
    ]);
    expect(checkZhuyin("ㄒㄧㄝˋ", "ㄒㄧㄝˋ ˙ㄒㄧㄝ").syllables[1]).toMatchObject({ given: null, ok: false });
  });
});

describe("the typing buffer", () => {
  const type = (inputs: string[], max?: number) => inputs.reduce((b, k) => bufferInput(b, k, max), emptyBuffer());

  test("a tone finishes the syllable; the neutral dot is typed last and written first", () => {
    expect(bufferText(type(["ㄒ", "ㄧ", "ㄝ", "ˋ", "ㄒ", "ㄧ", "ㄝ", "˙"]))).toBe("ㄒㄧㄝˋ ˙ㄒㄧㄝ");
    expect(bufferText(type(["ㄊ", "ㄚ", " "]))).toBe("ㄊㄚ");
    expect(type(["ㄊ", "ㄚ", " "]).done).toEqual(["ㄊㄚ"]);
    expect(bufferText(type(["ㄊ", "ㄚ"]))).toBe("ㄊㄚ"); // still open: reads as first tone
  });

  test("symbols land in their slot whatever the order, and replace what was there", () => {
    expect(bufferText(type(["ㄝ", "ㄧ", "ㄒ"]))).toBe("ㄒㄧㄝ");
    expect(bufferText(type(["ㄅ", "ㄆ", "ㄚ", "ㄛ"]))).toBe("ㄆㄛ");
  });

  test("a tone with nothing typed does nothing; the syllable cap holds", () => {
    expect(type(["ˋ", " ", "˙"])).toEqual(emptyBuffer());
    expect(bufferText(type(["ㄕ", "ˋ", "ㄅ", "ㄚ"], 1))).toBe("ㄕˋ");
  });

  test("backspace peels symbols, then reopens the previous syllable", () => {
    let b = type(["ㄨ", "ㄛ", "ˇ", "ㄇ", "ㄣ"]);
    b = bufferBackspace(b);
    expect(bufferText(b)).toBe("ㄨㄛˇ ㄇ");
    b = bufferBackspace(b);
    expect(bufferText(b)).toBe("ㄨㄛˇ");
    b = bufferBackspace(b);
    expect(b).toEqual({ done: [], cur: { initial: "", medial: "ㄨ", final: "ㄛ" } });
    b = bufferBackspace(bufferBackspace(bufferBackspace(b)));
    expect(b).toEqual(emptyBuffer());
  });
});

describe("zhuyin → pinyin", () => {
  test("the spelling rules", () => {
    const cases: Array<[string, string]> = [
      ["ㄕˋ", "shì"], ["ㄔ", "chī"], ["ㄙˋ", "sì"], ["ㄖˋ", "rì"], ["˙ㄗ", "zi"],
      ["ㄧ", "yī"], ["ㄨˇ", "wǔ"], ["ㄩˊ", "yú"], ["ㄧㄝˇ", "yě"], ["ㄨㄛˇ", "wǒ"], ["ㄩㄝˋ", "yuè"],
      ["ㄌㄧㄡˋ", "liù"], ["ㄉㄨㄟˋ", "duì"], ["ㄔㄨㄣ", "chūn"],
      ["ㄒㄧㄣ", "xīn"], ["ㄑㄧㄥˇ", "qǐng"], ["ㄓㄨㄥ", "zhōng"], ["ㄩㄥˋ", "yòng"], ["ㄒㄩㄥˊ", "xióng"],
      ["ㄑㄩˋ", "qù"], ["ㄒㄩㄝˊ", "xué"], ["ㄋㄩˇ", "nǚ"], ["ㄌㄩㄝˋ", "lüè"], ["ㄐㄩㄣ", "jūn"],
      ["ㄅㄛ", "bō"], ["ㄏㄜ", "hē"], ["ㄦˋ", "èr"], ["ㄨㄥ", "wēng"],
    ];
    for (const [z, p] of cases) expect(zhuyinSyllableToPinyin(z)).toBe(p);
    expect(zhuyinToPinyin("ㄒㄧㄝˋ ˙ㄒㄧㄝ")).toBe("xiè xie");
    expect(zhuyinSyllableToPinyin("ㄅ")).toBeNull(); // a bare ㄅ is not a syllable
    expect(zhuyinSyllableToPinyin("ㄍㄩ")).toBeNull();
  });

  test("inverts pinyin → zhuyin on every syllable in the pool", () => {
    for (const w of pool) {
      expect(zhuyinToPinyin(w.z)).toBe(w.p);
      for (const s of w.syls) expect(pinyinToZhuyin(s.p)).toBe(s.z);
    }
  });
});

describe("the word pool", () => {
  const row = (over: Partial<WordRow>): WordRow => ({ id: 1, trad: "好", pinyin: "hǎo", zhuyin: "ㄏㄠˇ", gloss: "good", ...over });

  test("keeps a clean row, lower-cases its pinyin, shortens its gloss", () => {
    expect(toPool([row({ pinyin: "Hǎo", gloss: "(bound form) good; well; proper; fine to do" })])).toEqual([
      { id: 1, t: "好", p: "hǎo", z: "ㄏㄠˇ", g: "good; well", syls: [{ z: "ㄏㄠˇ", p: "hǎo" }] },
    ]);
  });

  test("drops what cannot be read one way", () => {
    expect(toPool([row({ readings: '["hǎo","hào"]' })])).toEqual([]); // two readings
    expect(toPool([row({ readings: '["Hǎo","hǎo"]' })])).toHaveLength(1); // one, twice
    expect(toPool([row({ dup: 2 })])).toEqual([]); // two word rows
    expect(toPool([row({ pinyin: "hào" })])).toEqual([]); // pinyin and zhuyin disagree
    expect(toPool([row({ trad: "一會兒", pinyin: "yī huì r", zhuyin: "ㄧ ㄏㄨㄟˋ ˙ㄦ" })])).toEqual([]);
    expect(toPool([row({ trad: "OK", pinyin: "ōu kēi", zhuyin: "ㄡ ㄎㄟ" })])).toEqual([]);
    expect(toPool([row({}), row({ id: 2 })])).toHaveLength(1); // the same word twice
  });
});

describe("near misses", () => {
  test("always well-formed, never the answer, no repeats", () => {
    const syls = new Set(pool.flatMap((w) => w.syls.map((s) => s.z)));
    expect(syls.size).toBeGreaterThan(250);
    for (const z of syls) {
      const { tones, swaps } = nearMissSyllables(z);
      const all = [...tones, ...swaps];
      expect(tones).toHaveLength(4);
      expect(new Set(all).size).toBe(all.length);
      expect(all).not.toContain(z);
      for (const m of all) expect(parseZhuyinSyllable(m), `${z} → ${m}`).not.toBeNull();
      for (const m of swaps) expect(zhuyinSyllableToPinyin(m), `${z} → ${m}`).not.toBeNull();
    }
  });

  test("confusions run both ways and stay within a kind", () => {
    for (const z of ZHUYIN) {
      for (const o of confusedWith(z.s)) {
        expect(zhuyinSymbol(o)?.kind).toBe(z.kind);
        expect(confusedWith(o)).toContain(z.s);
      }
    }
  });

  test("a wrong word is one syllable off", () => {
    for (const seed of SEEDS) {
      for (const w of pool.slice(0, 120)) {
        const misses = nearMissWords(w.z, 3, seed);
        expect(misses.length).toBeGreaterThan(0);
        expect(new Set(misses).size).toBe(misses.length);
        for (const m of misses) {
          const a = splitZhuyin(m);
          const b = splitZhuyin(w.z);
          expect(a).toHaveLength(b.length);
          expect(a.filter((s, i) => s !== b[i])).toHaveLength(1);
        }
      }
    }
  });

  test("letter-by-letter spellings — the traps of the rules step", () => {
    expect(naiveZhuyin("liu")).toBe("ㄌㄧㄨ");
    expect(naiveZhuyin("dui")).toBe("ㄉㄨㄧ");
    expect(naiveZhuyin("shi")).toBe("ㄕㄧ");
    expect(naiveZhuyin("qu")).toBe("ㄑㄨ");
    expect(naiveZhuyin("yue")).toBe("ㄧㄨㄜ");
    expect(naiveZhuyin("zhong")).toBe("ㄓㄛㄥ");
    expect(naivePinyin(parseZhuyinSyllable("ㄌㄧㄡˋ")!)).toBe("liou");
    expect(naivePinyin(parseZhuyinSyllable("ㄕˋ")!)).toBe("sh");
    expect(naivePinyin(parseZhuyinSyllable("ㄧㄝˇ")!)).toBe("ie");
  });
});

// ---------- drill builders ----------

const faceKey = (f: { text?: string; glyph?: { c: string }; token?: { t: string } }) =>
  f.glyph?.c ?? f.token?.t ?? f.text ?? "";

/** Every drill, whatever it asks: valid against the schema, the answer among
 *  distinct options, unique ids, and only zhuyin items credited. */
function expectSound(exercises: Exercise[], label: string) {
  expect(exercises.length, label).toBeGreaterThan(0);
  expect(() => Pack.parse({ version: 1, kind: "drill", title: label, exercises })).not.toThrow();
  expect(new Set(exercises.map((e) => e.id)).size, `${label}: ids`).toBe(exercises.length);
  for (const e of exercises) {
    for (const id of e.itemIds) expect(id >= 21001 && id <= 21037, `${label} ${e.id}: item ${id}`).toBe(true);
    if (e.type === "pick") {
      const keys = e.options.map(faceKey);
      expect(keys.every(Boolean), `${label} ${e.id}: empty option`).toBe(true);
      expect(new Set(keys).size, `${label} ${e.id}: duplicate options ${keys.join(" | ")}`).toBe(keys.length);
      expect(e.answer, `${label} ${e.id}: answer index`).toBeLessThan(e.options.length);
      expect(e.options.length).toBeGreaterThanOrEqual(2);
      expect(e.options.length).toBeLessThanOrEqual(6);
      expect(e.stem || e.say, `${label} ${e.id}: nothing to answer from`).toBeTruthy();
    } else if (e.type === "zhuyin_type") {
      expect(normalizeZhuyin(e.answer), `${label} ${e.id}`).toBe(e.answer);
      expect(checkZhuyin(e.answer, e.answer).correct).toBe(true);
      expect(e.itemIds).toEqual(zhuyinIds(e.answer));
    } else {
      throw new Error(`${label}: unexpected exercise type ${e.type}`);
    }
  }
}

const picks = (exercises: Exercise[]) => exercises.filter((e) => e.type === "pick");
/** The right option's label. Zhuyin faces space their syllables wide; fold that back. */
const answerOf = (e: Extract<Exercise, { type: "pick" }>) => faceKey(e.options[e.answer]!).replace(/\u2003/g, " ");

describe("drill builders", () => {
  test("each group step: read, find and key every symbol, hear only medials and finals", () => {
    for (const seed of SEEDS) {
      for (const g of ZHUYIN_GROUPS) {
        const drill = groupDrill(g.n, pool, seed);
        expectSound(drill, `group ${g.n} seed ${seed}`);
        for (const s of g.title) {
          const id = zhuyinItemId(s)!;
          const initial = zhuyinSymbol(s)!.kind === "initial";
          expect(drill.some((x) => x.id === `g${g.n}-hear-${s}`)).toBe(!initial);
          for (const kind of initial ? ["read", "find", "key"] : ["read", "find", "hear", "key"]) {
            const e = drill.find((x) => x.id === `g${g.n}-${kind}-${s}`);
            expect(e, `g${g.n}-${kind}-${s}`).toBeDefined();
            expect(e!.itemIds).toEqual([id]);
          }
          const read = drill.find((x) => x.id === `g${g.n}-read-${s}`) as Extract<Exercise, { type: "pick" }>;
          expect(read.stem?.glyph?.c).toBe(s);
          expect(answerOf(read)).toBe(zhuyinSymbol(s)!.pinyin);
          const find = drill.find((x) => x.id === `g${g.n}-find-${s}`) as Extract<Exercise, { type: "pick" }>;
          expect(answerOf(find)).toBe(s);
          if (initial) continue;
          const hear = drill.find((x) => x.id === `g${g.n}-hear-${s}`) as Extract<Exercise, { type: "pick" }>;
          expect(answerOf(hear)).toBe(s);
          expect(hear.say).toMatch(/^[㐀-鿿]$/); // one character, read by the device voice
          expect(hear.stem).toBeUndefined();
        }
      }
    }
  });

  test("a group step only offers symbols already met", () => {
    for (const g of ZHUYIN_GROUPS) {
      const met = new Set(ZHUYIN.filter((z) => z.group <= g.n).map((z) => z.s));
      for (const e of picks(groupDrill(g.n, pool, 5))) {
        if (e.type !== "pick" || e.id.includes("-back-")) continue;
        for (const o of e.options) if (o.glyph) expect(met.has(o.glyph.c), `${e.id}: ${o.glyph.c}`).toBe(true);
      }
    }
  });

  test("what is said out loud really carries the symbol asked for", () => {
    const byWord = new Map(pool.map((w) => [w.t, w]));
    for (const seed of SEEDS) {
      for (const g of ZHUYIN_GROUPS) {
        for (const e of groupDrill(g.n, pool, seed)) {
          if (e.type !== "pick" || !e.say) continue;
          const w = byWord.get(e.say);
          if (!w) continue; // the symbol's own built-in example
          const right = answerOf(e);
          const p = parseZhuyinSyllable(w.z)!;
          expect(p[zhuyinSymbol(right)!.kind]).toBe(right);
          // …and none of the other options would also be right.
          for (const o of e.options) {
            const s = faceKey(o);
            if (s !== right) expect(p[zhuyinSymbol(s)!.kind]).not.toBe(s);
          }
        }
      }
    }
  });

  test("tones, rules, words, keys, typing and the symbol review", () => {
    for (const seed of SEEDS) {
      expectSound(toneDrill(pool, seed), `tones ${seed}`);
      expectSound(ruleDrill(pool, seed), `rules ${seed}`);
      expectSound(wordDrill(pool, seed), `words ${seed}`);
      expectSound(keysDrill(pool, seed), `keys ${seed}`);
      expectSound(typeDrill(pool, seed), `type ${seed}`);
      expectSound(mixDrill(ZHUYIN.map((z) => z.s), seed), `mix ${seed}`);
    }
    expect(mixDrill([], 1)).toEqual([]);
    expect(toneDrill(pool, 1).length).toBeGreaterThanOrEqual(10);
    expect(wordDrill(pool, 1)).toHaveLength(12);
    expect(keysDrill(pool, 1)).toHaveLength(10);
    expect(typeDrill(pool, 1)).toHaveLength(8);
  });

  test("every rule is drilled both ways, on syllables that show it", () => {
    for (const seed of SEEDS) {
      const drill = ruleDrill(pool, seed);
      for (const rule of RULES) {
        const mine = picks(drill).filter((e) => e.id.startsWith(`rule-${rule.id}-`));
        expect(mine.map((e) => e.id.split("-")[2]).sort(), rule.id).toEqual(["read", "spell"]);
        for (const e of mine) {
          const z = e.id.split("-").slice(3).join("-");
          expect(rule.match(parseZhuyinSyllable(z)!), `${rule.id}: ${z}`).toBe(true);
          const right = answerOf(e as Extract<Exercise, { type: "pick" }>);
          expect(right).toBe(e.id.includes("-spell-") ? z : zhuyinSyllableToPinyin(z));
        }
      }
    }
  });

  test("a word question has exactly one right option", () => {
    const top = pool.slice(0, 150);
    for (const seed of SEEDS) {
      for (const e of picks(wordDrill(pool, seed, 40))) {
        if (e.type !== "pick") continue;
        const [, ask, t] = e.id.split("-");
        const w = top.find((x) => x.t === t)!;
        const right = answerOf(e);
        expect(right).toBe(ask === "z2w" ? w.t : ask === "z2g" ? w.g : w.z);
        if (ask === "z2w") {
          // No other option is a homophone of the zhuyin shown.
          for (const o of e.options) if (o.token && o.token.t !== w.t) expect(top.find((x) => x.t === o.token!.t)!.z).not.toBe(w.z);
          expect(e.options.every((o) => o.hideReading)).toBe(true);
        }
      }
    }
  });

  test("the sprint deck mixes reading and typing, two to one", () => {
    for (const seed of SEEDS) {
      const deck = sprintDeck(pool, seed);
      expectSound(deck, `sprint ${seed}`);
      expect(deck.length).toBe(60);
      const typed = deck.filter((e) => e.type === "zhuyin_type");
      expect(typed.length).toBeGreaterThanOrEqual(18);
      expect(typed.length).toBeLessThanOrEqual(22);
      for (const e of typed) if (e.type === "zhuyin_type") expect(splitZhuyin(e.answer).length).toBeLessThanOrEqual(2);
    }
    expect(sprintDeck(pool, 1)).toEqual(sprintDeck(pool, 1)); // same seed, same deck
    expect(sprintDeck(pool, 1)).not.toEqual(sprintDeck(pool, 2));
  });

  test("sprint grading and the pass mark", () => {
    expect(sprintGrade("pick", 1500, 1)).toBe("easy");
    expect(sprintGrade("pick", 5000, 1)).toBe("good");
    expect(sprintGrade("pick", 9000, 1)).toBe("hard");
    expect(sprintGrade("zhuyin_type", 5000, 2)).toBe("easy");
    expect(sprintGrade("zhuyin_type", 5000, 1)).toBe("good");
    expect(sprintGrade("zhuyin_type", 9000, 1)).toBe("hard");
    const { passCorrect, maxWrong } = ZHUYIN_SPRINT;
    expect(sprintPassed(passCorrect, maxWrong)).toBe(true);
    expect(sprintPassed(passCorrect - 1, 0)).toBe(false);
    expect(sprintPassed(passCorrect + 10, maxWrong + 1)).toBe(false);
  });
});
