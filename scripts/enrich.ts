// Second-stage ingest: layers radicals, etymology, ancient forms, simplified
// forms and the grammar list on top of the committed seed (words / chars /
// components / decomp). No LLM anywhere — every field comes from an open
// dataset fetched by scripts/fetch-raw.sh.
//
// Reads  data/raw/*            (gitignored)
// Writes data/seed/char-info.json   per-character radical, strokes, simplified form, etymology, component roles
//        data/seed/word-info.json   per-word simplified form, TBCL level, frequency rank
//        data/seed/tbcl-words.json  words in Taiwan's official list (levels 1–5) that the seed lacked
//        data/seed/extra-chars.json characters those words bring in
//        data/seed/radicals.json    the 214 Kangxi radicals
//        data/seed/glyphs.json      attested ancient forms (oracle / bronze / seal / clerical)
//        data/seed/zhuyin.json      the 37 zhuyin symbols, as items
//        data/seed/grammar.json     TBCL grammar points, levels 1–3
//        data/seed/bridge.json      systematic simplified → traditional component conversions
//        data/seed/extra-components.json   components the etymology data names that the seed lacked
//
// Run: bash scripts/fetch-raw.sh && npx tsx scripts/enrich.ts
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { anyPinyinToZhuyin, normalizePinyin, numberedWordToMarked, pinyinToZhuyin } from "../shared/pinyin";
import { splitZhuyin, ZHUYIN, zhuyinSyllableToPinyin } from "../shared/zhuyin";

const ROOT = path.join(import.meta.dirname, "..");
const RAW = path.join(ROOT, "data", "raw");
const SEED = path.join(ROOT, "data", "seed");
const raw = (n: string) => fs.readFileSync(path.join(RAW, n), "utf8");
const seed = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(SEED, n), "utf8")) as T;
const write = (name: string, value: unknown) =>
  fs.writeFileSync(path.join(SEED, name), JSON.stringify(value, null, 1) + "\n");

type SeedRow = { trad: string; pinyin: string; zhuyin: string | null; gloss: string; data: Record<string, unknown> };
const words = seed<SeedRow[]>("words.json");
const chars = seed<SeedRow[]>("chars.json");
const components = seed<SeedRow[]>("components.json");
const decomp = seed<Array<{ char: string; components: string[] }>>("decomp.json");

const extraWords = seed<Array<SeedRow & { id: number }>>("extra-words.json"); // added in production by the old generator

/** One sheet of an .xlsx as rows of column letter → text. Enough for the plain tables used here. */
function readXlsx(file: string, sheet = "sheet1"): Array<Record<string, string>> {
  const xlsx = path.join(RAW, file);
  const unzip = (member: string) => execFileSync("unzip", ["-p", xlsx, member], { maxBuffer: 512 << 20, encoding: "utf8" });
  const unescape = (t: string) =>
    t
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
      .replace(/&amp;/g, "&");
  const strings = [...unzip("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unescape([...m[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );
  const rows: Array<Record<string, string>> = [];
  for (const row of unzip(`xl/worksheets/${sheet}.xml`).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: Record<string, string> = {};
    for (const c of row[1]!.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(?:<f>[\s\S]*?<\/f>)?(?:<v>([\s\S]*?)<\/v>)?[\s\S]*?<\/c>)/g)) {
      const shared = /t="s"/.test(c[2]!);
      cells[c[1]!] = c[3] === undefined ? "" : shared ? (strings[Number(c[3])] ?? "") : unescape(c[3]);
    }
    rows.push(cells);
  }
  return rows;
}

const charSet = new Set(chars.map((c) => c.trad));
const componentSet = new Set(components.map((c) => c.trad));
const bandOf = new Map(chars.map((c) => [c.trad, (c.data.tocflBand as number | undefined) ?? 7]));

// ---------- CEDICT: simplified forms, readings for new components ----------
type Cedict = { trad: string; simp: string; pinyinNum: string; defs: string[] };
const cedict = new Map<string, Cedict[]>();
for (const line of raw("cedict.txt").split("\n")) {
  if (line.startsWith("#")) continue;
  const m = /^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/\s*$/.exec(line);
  if (!m) continue;
  const e: Cedict = { trad: m[1]!, simp: m[2]!, pinyinNum: m[3]!, defs: m[4]!.split("/") };
  const list = cedict.get(e.trad) ?? [];
  list.push(e);
  cedict.set(e.trad, list);
}
const cedictPick = (trad: string): Cedict | null => {
  const list = cedict.get(trad) ?? [];
  return list.find((e) => /^[a-z]/.test(e.pinyinNum)) ?? list[0] ?? null;
};

// Unihan: the customary reading (kMandarin lists the mainland one first and Taiwan's second when they differ).
const mandarin = new Map<string, string>();
const definition = new Map<string, string>();
for (const line of raw("Unihan_Readings.txt").split("\n")) {
  if (!line.startsWith("U+")) continue;
  const [cp, field, value] = line.split("\t");
  if (!cp || !value) continue;
  const ch = String.fromCodePoint(parseInt(cp.slice(2), 16));
  if (field === "kMandarin") mandarin.set(ch, value.trim().split(" ").pop()!);
  else if (field === "kDefinition") definition.set(ch, value.split(";")[0]!.trim());
}

const simpOf = (trad: string): string | undefined => {
  const e = cedictPick(trad);
  return e && e.simp !== trad && [...e.simp].length === [...trad].length ? e.simp : undefined;
};

// ---------- TBCL word list + NAER frequency: Taiwan's own levels and commonness ----------
const norm = (p: string) => p.toLowerCase().replace(/[\s'’\-·]/g, "").normalize("NFC");
type Tbcl = { trad: string; level: number; pinyin: string; zhuyin: string; alt: string[]; hom: number | null };
const tbcl: Tbcl[] = [];
for (const row of readXlsx("tbcl-words.xlsx").slice(1)) {
  const lvl = /第(\d)\*?級/.exec(row.C ?? "");
  // "爸爸／爸" lists variants, "本1" numbers a homograph, "yīdiǎn (變) yìdiǎn" adds the sandhi reading.
  const forms = (row.B ?? "").split(/[／/]/).map((f) => f.replace(/\d+$/, "").trim()).filter(Boolean);
  const first = (cell: string | undefined) => (cell ?? "").split(" / ")[0]!.split("(變)")[0]!.trim();
  if (!lvl || !forms[0]) continue;
  const hom = /(\d+)$/.exec((row.B ?? "").split(/[／/]/)[0]!.trim());
  tbcl.push({ trad: forms[0], level: Number(lvl[1]), pinyin: first(row.E), zhuyin: first(row.D), alt: forms.slice(1), hom: hom ? Number(hom[1]) : null });
}
const tbclLevel = new Map<string, number>();
for (const t of tbcl) for (const f of [t.trad, ...t.alt]) tbclLevel.set(f, Math.min(tbclLevel.get(f) ?? 9, t.level));

const haveWord = new Set([...words, ...extraWords].map((w) => w.trad));
const rankWanted = new Set<string>([...haveWord, ...tbclLevel.keys()]);
const rank = new Map<string, number>();
for (const row of readXlsx("tbcl-freq.xlsx").slice(1)) {
  const n = Number(row.A);
  if (row.B && Number.isInteger(n) && rankWanted.has(row.B) && !rank.has(row.B)) rank.set(row.B, n);
}

// ---------- Lexicon fixes: the reading and meaning a learner should meet first ----------
// The original ingest took the first CC-CEDICT entry in pinyin order, which for many
// common characters is a rare, literary, vulgar or proper-noun one (會 huǐ, 上 shǎng,
// 說 shuì "to persuade", 鳥 diǎo, 中 "China"). A reading is replaced when Taiwan's TBCL
// list does not know it (or, for characters outside TBCL, when it is not Unihan's
// customary Taiwan reading); the meaning then comes from the CEDICT entry for that
// reading, and data/curated/glosses.json has the last word on the commonest items.
const JUNK_DEF =
  /^(surname |(old |archaic |euphemistic |Japanese |erhua )?variant of|used in |abbr\. (for|of)|see |also (written|pr\.)|CL:|Taiwan pr\.|old name for|\(old\) )/i;
const cleanDef = (d: string) =>
  d
    .replace(/\s*\((Taiwan|also|old|ancient) pr\.[^)]*\)/g, "")
    .replace(/\s*\(CL:[^)]*\)/g, "")
    .replace(/^\((bound form|literary|coll\.|dialect)\)\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
const sensesOf = (e: Cedict): string[] => e.defs.filter((d) => !JUNK_DEF.test(d.trim())).map(cleanDef).filter(Boolean);
const marked = (p: string) => numberedWordToMarked(p) ?? p;
/** The CEDICT entry for a reading: common-noun (lower-case) entries first; else one whose own Taiwan reading it is. */
function entryFor(trad: string, reading: string): Cedict | null {
  const list = (cedict.get(trad) ?? []).filter((e) => sensesOf(e).length > 0);
  const target = norm(reading);
  const lowerFirst = (es: Cedict[]) => es.find((e) => /^[a-z]/.test(e.pinyinNum)) ?? es[0];
  const byReading = list.filter((e) => norm(marked(e.pinyinNum)) === target);
  // Only a stand-alone "Taiwan pr. [...]" applies to the whole entry; one inside a sense is that sense's.
  const byTaiwan = list.filter((e) =>
    e.defs.some((d) => {
      const m = /^Taiwan pr\. \[([^\]]+)\]$/.exec(d.trim());
      return m && norm(marked(m[1]!)) === target;
    }),
  );
  const found = lowerFirst(byReading) ?? lowerFirst(byTaiwan);
  if (found) return found;
  // "台灣: variant of 臺灣" — take the meaning of the form it points to.
  for (const e of cedict.get(trad) ?? []) {
    const m = /^variant of ([^|\[]+)/.exec(e.defs[0] ?? "");
    if (m && m[1] !== trad && norm(marked(e.pinyinNum)) === target) return entryFor(m[1]!, reading);
  }
  return null;
}
const tbclReadings = new Map<string, Tbcl[]>(); // form → its TBCL entries, homograph order
for (const t of tbcl) tbclReadings.set(t.trad, [...(tbclReadings.get(t.trad) ?? []), t]);
const spacedPinyin = (p: string) => normalizePinyin(p) ?? p;
const sameReading = (a: string, b: string) => a.replace(/\s+/g, "").normalize("NFC") === b.replace(/\s+/g, "").normalize("NFC");

type Fix = { pinyin?: string; zhuyin?: string; gloss?: string; senses?: string[]; mainlandPr?: null };
const fixes: Record<string, Fix> = {};
const GLOSS_MAX = 48;
const shortSense = (s: string) => (s.length <= GLOSS_MAX ? s : s.split("; ").reduce((acc, part) => (acc && (acc + "; " + part).length > GLOSS_MAX ? acc : acc ? acc + "; " + part : part), ""));
// A character that is not a TBCL word on its own takes its reading in the most frequent TBCL
// word that contains it: 了 le (為了), 應 yīng (應該), 校 xiào (學校), 奇 qí (奇怪), 危 wéi
// (the Taiwan reading; Unihan has wēi). Syllables come from TBCL's spaced zhuyin: its pinyin has no spaces,
// and splitting "dàngāo" by rule gives "dàng āo".
const inWords = new Map<string, { word: string; pinyin: string; zhuyin: string; rank: number }[]>();
for (const t of tbcl) {
  const cs = [...t.trad];
  const zy = splitZhuyin(t.zhuyin || "");
  if (cs.length < 2 || zy.length !== cs.length) continue;
  cs.forEach((c, i) => {
    const pinyin = zhuyinSyllableToPinyin(zy[i]!);
    if (!pinyin) return;
    inWords.set(c, [...(inWords.get(c) ?? []), { word: t.trad, pinyin, zhuyin: zy[i]!, rank: rank.get(t.trad) ?? 1e6 }]);
  });
}
function readingInWords(c: string): { pinyin: string; zhuyin?: string } | null {
  const all = inWords.get(c) ?? [];
  if (!all.length) return null;
  return [...all].sort((a, b) => a.rank - b.rank)[0]!;
}

function fixRow(kind: "word" | "char", r: SeedRow): void {
  const single = [...r.trad].length === 1;
  const fix: Fix = {};
  let reading = r.pinyin;
  const known = tbclReadings.get(r.trad) ?? [];
  if (known.length) {
    // A character takes Unihan's customary Taiwan reading when TBCL lists it (行 xíng, 得 dé),
    // else TBCL's first (commonest) one. A word keeps any reading TBCL lists.
    // Case matters: "Zhōng" is the proper-noun entry, "zhōng" the word.
    const customary = kind === "char" ? known.find((t) => sameReading(spacedPinyin(t.pinyin), mandarin.get(r.trad) ?? "")) : undefined;
    const keep = !customary && known.some((t) => sameReading(spacedPinyin(t.pinyin), reading));
    const t = customary ?? known[0]!;
    if (!keep && !sameReading(spacedPinyin(t.pinyin), reading)) {
      reading = spacedPinyin(t.pinyin);
      fix.pinyin = reading;
      fix.zhuyin = t.zhuyin || anyPinyinToZhuyin(reading) || undefined;
    }
  } else if (kind === "char") {
    const w = readingInWords(r.trad);
    const target = inWords.has(r.trad) ? w?.pinyin : mandarin.get(r.trad);
    if (target && !sameReading(target, reading)) {
      reading = target;
      fix.pinyin = reading;
      fix.zhuyin = w?.zhuyin || anyPinyinToZhuyin(reading) || undefined;
    }
  }
  if (fix.pinyin && r.data.mainlandPr && sameReading(String(r.data.mainlandPr), fix.pinyin)) fix.mainlandPr = null;
  // Single characters: the meaning of the reading shown. Longer words keep their gloss unless it is a cross-reference.
  if (single || fix.pinyin || JUNK_DEF.test(r.gloss) || !r.gloss) {
    const e = entryFor(r.trad, reading);
    const senses = e ? sensesOf(e) : [];
    if (senses.length) {
      const gloss = shortSense(senses[0]!);
      if (gloss !== r.gloss) fix.gloss = gloss;
      if (single) fix.senses = senses.slice(1, 6);
    }
  }
  if (Object.keys(fix).length) fixes[`${kind}|${r.trad}`] = fix;
}
for (const w of [...words, ...extraWords]) fixRow("word", w);
for (const c of chars) fixRow("char", c);

type WordInfo = { simp?: string; tbcl?: number; rank?: number };
const wordInfo: Record<string, WordInfo> = {};
for (const w of [...words, ...extraWords]) {
  const simp = simpOf(w.trad);
  const level = tbclLevel.get(w.trad);
  const r = rank.get(w.trad);
  const out: WordInfo = { ...(simp ? { simp } : {}), ...(level ? { tbcl: level } : {}), ...(r ? { rank: r } : {}) };
  if (Object.keys(out).length) wordInfo[w.trad] = out;
}

// Words the official list has and the seed lacks. Levels 1–5 reach roughly B2; each needs an
// English gloss, which only CEDICT can give.
const tbclWords: SeedRow[] = [];
let tbclNoGloss = 0;
const tbclNewChars = new Set<string>();
{
  const seen = new Set<string>();
  for (const t of tbcl) {
    if (t.level > 5 || haveWord.has(t.trad) || seen.has(t.trad)) continue;
    seen.add(t.trad);
    const byReading = entryFor(t.trad, t.pinyin);
    const entry = byReading ?? (cedict.get(t.trad) ?? []).find((e) => /^[a-z]/.test(e.pinyinNum) && sensesOf(e).length);
    const defs = entry ? sensesOf(entry) : [];
    if (!entry || defs.length === 0) {
      tbclNoGloss++;
      continue;
    }
    // TBCL prints pinyin unspaced; CEDICT's spacing is the app's convention when the reading agrees.
    const pinyin = spacedPinyin(t.pinyin);
    const simp = simpOf(t.trad);
    const r = rank.get(t.trad);
    for (const c of t.trad) if (/[㐀-鿿]/.test(c) && !charSet.has(c)) tbclNewChars.add(c);
    tbclWords.push({
      trad: t.trad,
      pinyin,
      zhuyin: t.zhuyin || anyPinyinToZhuyin(pinyin),
      gloss: shortSense(defs[0]!),
      data: {
        tocflBand: t.level, // the same 7-step scale the rest of the app orders by
        tbcl: t.level,
        ...(r ? { rank: r } : {}),
        ...(simp ? { simp } : {}),
        ...(defs.length > 1 ? { senses: defs.slice(1, 6) } : {}),
        ...(t.alt.length ? { altForms: t.alt } : {}),
        source: "tbcl",
      },
    });
  }
}

// Characters the added words bring in join the character set, at the level of their first word.
const extraChars: SeedRow[] = [];
{
  const level = new Map<string, number>();
  for (const w of tbclWords) {
    for (const c of w.trad) {
      if (tbclNewChars.has(c)) level.set(c, Math.min(level.get(c) ?? 9, w.data.tbcl as number));
    }
  }
  for (const ch of [...tbclNewChars].sort((a, b) => level.get(a)! - level.get(b)! || a.localeCompare(b))) {
    const e = cedictPick(ch);
    const pinyin = e ? (numberedWordToMarked(e.pinyinNum) ?? "") : "";
    const row: SeedRow = {
      trad: ch,
      pinyin,
      zhuyin: e ? pinyinToZhuyin(e.pinyinNum) : null,
      gloss: e?.defs.find((d) => !/variant of|^surname /i.test(d)) ?? e?.defs[0] ?? "",
      data: { tocflBand: level.get(ch)!, source: "tbcl" },
    };
    fixRow("char", row);
    extraChars.push(row);
    chars.push(row);
    charSet.add(ch);
    bandOf.set(ch, level.get(ch)!);
  }
}

// ---------- Unihan: radical + strokes ----------
const rs = new Map<string, { radical: number; residual: number }>();
const strokes = new Map<string, number>();
for (const line of raw("Unihan_IRGSources.txt").split("\n")) {
  if (!line.startsWith("U+")) continue;
  const [cp, field, value] = line.split("\t");
  if (!cp || !value) continue;
  const ch = String.fromCodePoint(parseInt(cp.slice(2), 16));
  if (field === "kRSUnicode") {
    // "39.13", "120'.3" (simplified radical form), sometimes several — the first is primary.
    const m = /^(\d+)'*\.(-?\d+)/.exec(value.split(" ")[0]!);
    if (m) rs.set(ch, { radical: Number(m[1]), residual: Number(m[2]) });
  } else if (field === "kTotalStrokes") {
    strokes.set(ch, Number(value.split(" ")[0]));
  }
}

// ---------- Radicals: Wikipedia table (variants, meaning, pinyin) x CJKRadicals ----------
type Radical = {
  n: number;
  radical: string;
  variants: string[];
  strokes: number;
  meaning: string;
  term: string | null; // the everyday Chinese name of the component, e.g. 三點水
  pinyin: string;
  zhuyin: string | null;
  count: number; // how many of the app's characters are filed under it
  examples: string[]; // commonest first
};
const unified = new Map<number, string>(); // radical number → unified ideograph
for (const line of raw("CJKRadicals.txt").split("\n")) {
  const m = /^(\d+); [0-9A-F]+; ([0-9A-F]+)/.exec(line); // plain numbers only: N' rows are simplified forms
  if (m) unified.set(Number(m[1]), String.fromCodePoint(parseInt(m[2]!, 16)));
}
const stripWiki = (s: string): string =>
  s
    .replace(/<ref[^>]*>.*?<\/ref>|<ref[^>]*\/>/g, "")
    .replace(/\{\{(?:lang|transliteration|linktext)\|(?:[^|}]*\|)*([^|}]*)\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?|<\/?big>|<br\s*\/?>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// The table writes positional variants with CJK Radicals Supplement codepoints; fonts and
// hanzi-writer know the unified ones.
const VARIANT_NORMAL: Record<string, string> = {
  "⺿": "艹", "⻌": "辶", "⻍": "辶", "⻎": "辶", "⻏": "阝", "⻖": "阝", "⻂": "衤", "⺲": "罒",
  "⺮": "𥫗", "⺗": "㣺", "⺼": "月", "⻊": "𧾷",
};
// Japanese / simplified shapes and look-alike characters that are not variants a Taiwan reader meets.
const VARIANT_DROP = new Set(["户", "戸", "靣", "髙", "斉", "么", "丬", "母", "西"]);
// Kangxi shape → Taiwan standard shape, where the two differ.
const TAIWAN_FORM: Record<string, string> = { "靑": "青" };
const stSimple = new Map<string, string>();
for (const line of raw("STCharacters.txt").split("\n")) {
  const [k, v] = line.split("\t");
  if (k && v) stSimple.set(k, v.split(" ")[0]!);
}
const toTrad = (s: string) => [...s].map((c) => stSimple.get(c) ?? c).join("");

const radicals: Radical[] = [];
{
  const wiki = raw("kangxi-radicals.wiki");
  const table = wiki.slice(wiki.indexOf("==Table=="));
  for (const block of table.split(/\n\|-+\n/)) {
    const cells = block.split("\n").filter((l) => l.startsWith("|") && !l.startsWith("|}"));
    const num = /\[\[Radical (\d+)\|\d+\]\]/.exec(cells[0] ?? "");
    if (!num || cells.length < 6) continue;
    const n = Number(num[1]);
    const forms = stripWiki(cells[1]!.slice(1));
    const kangxi = unified.get(n) ?? [...forms][0]!;
    const main = TAIWAN_FORM[kangxi] ?? kangxi;
    const inParens = /[（(]([^）)]*)[）)]/.exec(forms)?.[1] ?? "";
    const variants = [
      ...new Set(
        inParens
          .split(/[、,，\s]+/)
          .map((v) => VARIANT_NORMAL[v.trim()] ?? v.trim())
          .filter((v) => v && !VARIANT_DROP.has(v)),
      ),
    ].filter((v) => v !== main && v !== kangxi && [...v].length === 1);
    const pinyinRaw = stripWiki(cells[5]!.slice(1)).split(/[,;/ ]/)[0] ?? "";
    const pinyin = normalizePinyin(pinyinRaw) ?? pinyinRaw;
    radicals.push({
      n,
      radical: main,
      variants,
      strokes: Number(stripWiki(cells[2]!.slice(1))) || strokes.get(main) || 0,
      meaning: stripWiki(cells[3]!.slice(1)).replace(/\s*\(.*$/, "").trim(),
      term: toTrad(stripWiki(cells[4]!.slice(1))) || null,
      pinyin,
      zhuyin: anyPinyinToZhuyin(pinyin),
      count: 0,
      examples: [],
    });
  }
}
if (radicals.length !== 214) throw new Error(`expected 214 radicals, parsed ${radicals.length}`);
const radicalByN = new Map(radicals.map((r) => [r.n, r]));
{
  const filed = new Map<number, string[]>();
  for (const c of chars) {
    const r = rs.get(c.trad);
    if (!r) continue;
    const list = filed.get(r.radical) ?? [];
    list.push(c.trad);
    filed.set(r.radical, list);
  }
  for (const r of radicals) {
    // Commonest (lowest band) first; a character that *is* the radical is not an example of it.
    const list = (filed.get(r.n) ?? []).sort((a, b) => (bandOf.get(a) ?? 9) - (bandOf.get(b) ?? 9));
    r.count = list.length;
    r.examples = list.filter((c) => c !== r.radical && !r.variants.includes(c)).slice(0, 12);
  }
}

// ---------- Dong Chinese: etymology, component roles, ancient forms ----------
type DongRow = {
  character: string;
  gloss: string | null;
  hint: string | null;
  components: Array<{ character: string; type: string[] | string; hint?: string | null }> | null;
  simplified_variants: string[] | null;
  historical_images: Array<{ era?: string; url: string; type: string; source?: string; description?: string }> | null;
  stroke_count_trad: number | null;
};
type Role = "semantic" | "phonetic" | "iconic" | "form";
type CharInfo = {
  radical?: number;
  strokes?: number;
  simp?: string;
  etym?: { type?: "pictograph" | "ideograph" | "phonosemantic" | "other"; hint?: string; forms?: Record<string, number> };
  parts?: Array<{ c: string; role: Role; note?: string }>; // etymological components, in order
};
type GlyphRow = { char: string; form: string; n: number; url: string; src: string; era: string | null; note: string | null };

const FORM_OF: Record<string, string> = { Oracle: "oracle", Bronze: "bronze", Seal: "seal", Clerical: "clerical" };
const MAX_PER_FORM = 4;
const roleOf = (types: string[]): Role =>
  types.includes("sound") ? "phonetic" : types.includes("meaning") ? "semantic" : types.includes("iconic") ? "iconic" : "form";

// Everything the app may want to look up: its characters, components, radicals and their variants.
const wanted = new Set<string>([...charSet, ...componentSet]);
for (const r of radicals) {
  wanted.add(r.radical);
  for (const v of r.variants) wanted.add(v);
}

const info: Record<string, CharInfo> = {};
const glyphs: GlyphRow[] = [];
const dong = new Map<string, DongRow>();
const loadDong = async (want: Set<string>) => {
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(RAW, "dong.jsonl")) });
  for await (const line of rl) {
    // Cheap pre-filter: the character is always the first field.
    const m = /^\{"character":"([^"]+)"/.exec(line);
    if (!m || !want.has(m[1]!) || dong.has(m[1]!)) continue;
    dong.set(m[1]!, JSON.parse(line) as DongRow);
  }
};
await loadDong(wanted);
// Components the etymology names that the seed never had (the IDS data splits by shape, not by origin).
const newComponents = new Set<string>();
for (const row of dong.values()) {
  for (const c of row.components ?? []) {
    if ([...c.character].length === 1 && !charSet.has(c.character) && !componentSet.has(c.character)) {
      newComponents.add(c.character);
    }
  }
}
for (const r of radicals) for (const v of [r.radical, ...r.variants]) if (!charSet.has(v) && !componentSet.has(v)) newComponents.add(v);
await loadDong(newComponents);
for (const c of newComponents) wanted.add(c);

for (const ch of wanted) {
  const out: CharInfo = {};
  const r = rs.get(ch);
  if (r) out.radical = r.radical;
  const st = strokes.get(ch);
  if (st) out.strokes = st;

  const row = dong.get(ch);
  const simp = row?.simplified_variants?.[0] ?? cedictPick(ch)?.simp;
  if (simp && simp !== ch && [...simp].length === 1) out.simp = simp;

  if (row) {
    const parts = (row.components ?? [])
      .filter((c) => [...c.character].length === 1)
      .map((c) => {
        const types = Array.isArray(c.type) ? c.type : [c.type];
        const note = c.hint?.trim();
        return { c: c.character, role: roleOf(types), ...(note ? { note } : {}) };
      });
    if (parts.length) out.parts = parts;

    const hint = row.hint?.trim() || undefined;
    const hasSound = parts.some((p) => p.role === "phonetic");
    // A picture built from pictures stays an ideograph even when one part also hints the sound (學, 明).
    const type = /^phonosemantic/i.test(hint ?? "")
      ? "phonosemantic"
      : parts.length === 0 && /pictograph|depicts|picture of/i.test(hint ?? "")
        ? "pictograph"
        : parts.some((p) => p.role === "iconic") || (parts.length > 0 && parts.every((p) => p.role === "semantic"))
          ? "ideograph"
          : hasSound
            ? "phonosemantic"
            : hint
              ? "other"
              : undefined;

    const forms: Record<string, number> = {};
    const byForm = new Map<string, DongRow["historical_images"]>();
    for (const img of row.historical_images ?? []) {
      const form = FORM_OF[img.type];
      if (!form || img.source !== "academia-sinica") continue;
      const list = byForm.get(form) ?? [];
      list!.push(img);
      byForm.set(form, list);
    }
    for (const [form, list] of byForm) {
      // For seal script the Shuowen small-seal form is the canonical one: show it first.
      const ordered = form === "seal" ? [...list!].sort((a, b) => Number(/Shuowen/.test(b.era ?? "")) - Number(/Shuowen/.test(a.era ?? ""))) : list!;
      ordered.slice(0, MAX_PER_FORM).forEach((img, n) => {
        glyphs.push({ char: ch, form, n, url: img.url, src: "sinica", era: img.era ?? null, note: img.description ?? null });
      });
      forms[form] = Math.min(list!.length, MAX_PER_FORM);
    }
    if (type || hint || Object.keys(forms).length) {
      out.etym = { ...(type ? { type } : {}), ...(hint ? { hint } : {}), ...(Object.keys(forms).length ? { forms } : {}) };
    }
  }
  if (Object.keys(out).length) info[ch] = out;
}

// Components the etymology names but the seed lacked: reading and gloss from CEDICT, else Unihan / Dong.
const variantOwner = new Map<string, Radical>();
for (const r of radicals) for (const v of r.variants) if (!variantOwner.has(v)) variantOwner.set(v, r);
const extraComponents: SeedRow[] = [...newComponents].sort().map((ch) => {
  const e = cedictPick(ch);
  const owner = variantOwner.get(ch);
  const pinyin = e ? (numberedWordToMarked(e.pinyinNum) ?? "") : (normalizePinyin(mandarin.get(ch) ?? "") ?? mandarin.get(ch) ?? owner?.pinyin ?? "");
  const gloss =
    (owner ? `${owner.meaning} (form of ${owner.radical})` : null) ??
    e?.defs.find((d) => !/variant of|^component in/i.test(d)) ??
    dong.get(ch)?.gloss ??
    definition.get(ch) ??
    e?.defs[0] ??
    "";
  return { trad: ch, pinyin, zhuyin: pinyin ? anyPinyinToZhuyin(pinyin) : null, gloss, data: {} };
});

// ---------- Bridge: 简化字总表 table 2 (components that simplify the same way everywhere) ----------
const twVariant = new Map<string, string>();
for (const line of raw("TWVariants.txt").split("\n")) {
  const [k, v] = line.split("\t");
  if (k && v) twVariant.set(k, v.split(" ")[0]!);
}
type BridgeRow = {
  simp: string;
  trad: string;
  kind: "char" | "component";
  simpNote?: string; // where a rare component shape lives, e.g. 杨右旁 — most fonts cannot draw the shape itself
  tradNote?: string;
  uses: number;
  examples: string[];
};
const bridge: BridgeRow[] = [];
{
  const wiki = raw("jianhuazi.wiki");
  const t2 = wiki.slice(wiki.indexOf("===第二表==="), wiki.indexOf("===第三表==="));
  const body = t2.slice(0, t2.indexOf("====注释===="));
  const one = (s: string): { c: string; note?: string } | null => {
    // plain "爱", or [[:File:U200D3.svg|{{!|𠃓|杨右旁}}]] for shapes outside the BMP
    const tpl = /\{\{!\|([^|}]+)\|([^}]*)\}\}/.exec(s);
    const c = (tpl ? tpl[1]! : s.replace(/\{\{fn\|[^}]*\}\}/g, "")).trim();
    if ([...c].length !== 1) return null;
    const note = tpl?.[2]?.split("，").pop()?.trim();
    return { c, ...(note ? { note } : {}) };
  };
  // The table prints mainland traditional shapes (産, 録, 殻); the app wants Taiwan's (產, 錄, 殼).
  const known = (c: string) => charSet.has(c) || componentSet.has(c);
  const taiwanForm = (simp: string, trad: string): string => {
    const viaSimp = stSimple.get(simp);
    const options = [trad, twVariant.get(trad), viaSimp, viaSimp && twVariant.get(viaSimp)].filter((c): c is string => !!c);
    return options.find(known) ?? twVariant.get(trad) ?? trad;
  };
  let kind: BridgeRow["kind"] = "char";
  for (const line of body.split("\n")) {
    if (line.includes("简化偏旁") && line.startsWith("::")) kind = "component";
    const m = /^:(?!:)(.+?)〔(.+?)〕/.exec(line);
    if (!m) continue;
    const simp = one(m[1]!);
    const trad = one(m[2]!);
    if (!simp || !trad) continue;
    bridge.push({
      simp: simp.c,
      trad: taiwanForm(simp.c, trad.c),
      kind,
      ...(simp.note ? { simpNote: simp.note } : {}),
      ...(trad.note ? { tradNote: toTrad(trad.note) } : {}),
      uses: 0,
      examples: [],
    });
  }
  // How much each conversion unlocks: the app's characters that contain the traditional form.
  const contains = new Map<string, Set<string>>(); // component → characters built on it (transitively)
  const direct = new Map(decomp.map((d) => [d.char, d.components]));
  const closure = (ch: string, seen = new Set<string>()): Set<string> => {
    for (const c of direct.get(ch) ?? []) {
      if (seen.has(c)) continue;
      seen.add(c);
      closure(c, seen);
    }
    return seen;
  };
  for (const c of chars) {
    for (const part of closure(c.trad)) {
      const set = contains.get(part) ?? new Set<string>();
      set.add(c.trad);
      contains.set(part, set);
    }
  }
  // 訁 and 釒 are side forms of 言 and 金: the shape data files them under the full character,
  // and the simplification applies where they are the radical.
  const SIDE_FORM: Record<string, { base: string; radical: number }> = {
    "訁": { base: "言", radical: 149 },
    "釒": { base: "金", radical: 167 },
  };
  for (const b of bridge) {
    const side = SIDE_FORM[b.trad];
    const pool = side
      ? [...(contains.get(side.base) ?? [])].filter((c) => rs.get(c)?.radical === side.radical)
      : [...(contains.get(b.trad) ?? [])];
    // Only characters whose simplified form really differs are worth showing.
    const list = pool.filter((c) => info[c]?.simp).sort((a, z) => (bandOf.get(a) ?? 9) - (bandOf.get(z) ?? 9));
    b.uses = list.length + (charSet.has(b.trad) ? 1 : 0);
    b.examples = list.slice(0, 8);
  }
}

// ---------- Zhuyin symbols as items ----------
const zhuyin = ZHUYIN.map((z) => ({
  trad: z.s,
  pinyin: z.pinyin,
  zhuyin: z.s,
  gloss: `${z.kind}: ${z.pinyin}`,
  data: { zhuyinKind: z.kind, group: z.group, key: z.key, example: z.example, ...(z.note ? { note: z.note } : {}) },
}));

// ---------- TBCL grammar points ----------
type GrammarPoint = { key: string; n: number; title: string; level: number; star: boolean; stage: string; examples: string[] };
const grammar: GrammarPoint[] = [];
{
  for (const cells of readXlsx("tbcl-grammar.xlsx")) {
    const n = Number(cells.A);
    const lvl = /第(\d)(\*?)級/.exec(cells.D ?? "");
    if (!Number.isInteger(n) || n <= 0 || !lvl || !cells.B) continue;
    const level = Number(lvl[1]);
    if (level > 3) continue; // levels 1–3 ≈ A1–B1; the rest can come later
    // "1. 這是什麼？2. 那是誰？" → separate sentences; "A：…B：…" dialogues stay whole.
    const text = (cells.E ?? "").trim();
    const examples = (
      /[AB]\s*[：:]/.test(text)
        ? [text]
        : /^\s*1[.．、]/.test(text)
          ? text.split(/\s*\d+[.．、]\s*/)
          : text.split(/(?<=[。？！][」』）)]?)(?![」』）)])\s*/)
    )
      .map((s) => s.trim())
      .filter(Boolean);
    grammar.push({
      key: `tbcl-${String(n).padStart(3, "0")}`,
      n,
      title: cells.B.trim(),
      level,
      star: lvl[2] === "*",
      stage: (cells.C ?? "").trim(),
      examples,
    });
  }
}

// ---------- write ----------
write("char-info.json", info);
// A character whose meaning is still only a cross-reference ("used in 蘋果", "(phonetic)") or
// the sound spelled out (媽 "ma") takes its next sense, else the meaning of its commonest word:
// 蘋 "apple (蘋果)".
{
  const toneless = (p: string) => p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const wordGloss = new Map<string, string>();
  for (const w of [...words, ...extraWords, ...tbclWords]) {
    const g = fixes[`word|${w.trad}`]?.gloss ?? w.gloss;
    if (g && !JUNK_DEF.test(g)) wordGloss.set(w.trad, g);
  }
  const NO_MEANING = (g: string, pinyin: string) => !g || JUNK_DEF.test(g) || /^\(?phonetic/i.test(g) || toneless(g) === toneless(pinyin);
  let fellBack = 0;
  for (const c of chars) {
    const key = `char|${c.trad}`;
    const f = fixes[key] ?? {};
    const gloss = f.gloss ?? c.gloss;
    const pinyin = f.pinyin ?? c.pinyin;
    if (!NO_MEANING(gloss, pinyin)) continue;
    const senses = (f.senses ?? (c.data.senses as string[] | undefined) ?? []).filter((x) => !NO_MEANING(x, pinyin));
    let next: string | null = senses.length ? shortSense(senses.join("; ")) : null;
    if (!next) {
      const glossOf = (w: { word: string }) => {
        if (wordGloss.has(w.word)) return wordGloss.get(w.word)!;
        const t = tbclReadings.get(w.word)?.[0];
        const e = t ? entryFor(w.word, spacedPinyin(t.pinyin)) : null;
        return e ? (sensesOf(e)[0] ?? null) : null;
      };
      const best = [...(inWords.get(c.trad) ?? [])].sort((a, b) => a.rank - b.rank).find((w) => glossOf(w));
      if (best) next = `${shortSense(glossOf(best)!.split("; ")[0]!)} (${best.word})`;
    }
    if (next && next !== gloss) {
      fixes[key] = { ...f, gloss: next };
      fellBack++;
    }
  }
  console.log(`meaning from senses or commonest word: ${fellBack} characters`);
}

// Hand-curated meanings for the commonest items win over everything above.
const curatedPath = path.join(ROOT, "data", "curated", "glosses.json");
const curated = fs.existsSync(curatedPath)
  ? (JSON.parse(fs.readFileSync(curatedPath, "utf8")) as Record<string, string | { gloss: string; pinyin?: string; senses?: string[] }>)
  : {};
let curatedUsed = 0;
const wordRow = new Map([...words, ...extraWords, ...tbclWords].map((w) => [w.trad, w]));
const charRow = new Map(chars.map((c) => [c.trad, c]));
for (const [key, value] of Object.entries(curated)) {
  if (key.startsWith("_")) continue; // comments
  const v = typeof value === "string" ? { gloss: value } : value;
  const targets = key.includes("|") ? [key] : [`word|${key}`, `char|${key}`];
  for (const t of targets) {
    const [kind, trad] = t.split("|") as ["word" | "char", string];
    const exists = kind === "word" ? haveWord.has(trad) || tbclWords.some((w) => w.trad === trad) : charSet.has(trad);
    if (!exists) continue;
    const now = fixes[t]?.pinyin ?? (kind === "word" ? wordRow.get(trad) : charRow.get(trad))?.pinyin ?? "";
    const reading =
      v.pinyin && !sameReading(spacedPinyin(v.pinyin), now)
        ? { pinyin: spacedPinyin(v.pinyin), zhuyin: anyPinyinToZhuyin(v.pinyin) ?? undefined }
        : {};
    fixes[t] = { ...fixes[t], ...reading, gloss: v.gloss, ...(v.senses ? { senses: v.senses } : {}) };
    curatedUsed++;
  }
}
write("fixes.json", Object.fromEntries(Object.entries(fixes).sort(([a], [b]) => a.localeCompare(b))));
write("word-info.json", wordInfo);
write("tbcl-words.json", tbclWords);
write("extra-chars.json", extraChars);
write("radicals.json", radicals);
write("glyphs.json", glyphs);
write("zhuyin.json", zhuyin);
write("grammar.json", grammar);
write("bridge.json", bridge);
write("extra-components.json", extraComponents);

const withForm = (f: string) => Object.values(info).filter((i) => (i.etym?.forms?.[f] ?? 0) > 0).length;
const inChars = (pred: (i: CharInfo) => boolean) => chars.filter((c) => info[c.trad] && pred(info[c.trad]!)).length;
console.log(`characters:      ${chars.length} (radical known: ${inChars((i) => i.radical !== undefined)}, etymology: ${inChars((i) => !!i.etym?.hint)}, typed parts: ${inChars((i) => !!i.parts)})`);
console.log(`simplified ≠:    ${inChars((i) => !!i.simp)} chars, ${Object.values(wordInfo).filter((w) => w.simp).length} words`);
console.log(`TBCL:            ${tbcl.length} entries; seed words with a level ${Object.values(wordInfo).filter((w) => w.tbcl).length}, with a frequency rank ${Object.values(wordInfo).filter((w) => w.rank).length}`);
console.log(`  added ${tbclWords.length} missing words — ${[1, 2, 3, 4, 5].map((l) => `L${l} ${tbclWords.filter((w) => w.data.tbcl === l).length}`).join(", ")}; no CEDICT gloss: ${tbclNoGloss}; characters outside the seed: ${tbclNewChars.size}`);
console.log(`ancient forms:   ${glyphs.length} images — oracle ${withForm("oracle")}, bronze ${withForm("bronze")}, seal ${withForm("seal")}, clerical ${withForm("clerical")} entries`);
console.log(`  of the app's ${chars.length} chars: oracle ${inChars((i) => (i.etym?.forms?.oracle ?? 0) > 0)}, bronze ${inChars((i) => (i.etym?.forms?.bronze ?? 0) > 0)}, seal ${inChars((i) => (i.etym?.forms?.seal ?? 0) > 0)}`);
console.log(`lexicon fixes:   ${Object.values(fixes).filter((f) => f.pinyin).length} readings, ${Object.values(fixes).filter((f) => f.gloss).length} glosses (${curatedUsed} curated)`);
console.log(`radicals:        ${radicals.length} (with characters in the app: ${radicals.filter((r) => r.count > 0).length})`);
console.log(`new components:  ${extraComponents.length}`);
console.log(`bridge rows:     ${bridge.length} (${bridge.filter((b) => b.kind === "component").length} pure components)`);
console.log(`grammar points:  ${grammar.length} — ${[1, 2, 3].map((l) => `L${l} ${grammar.filter((g) => g.level === l && !g.star).length}+${grammar.filter((g) => g.level === l && g.star).length}*`).join(", ")}`);
