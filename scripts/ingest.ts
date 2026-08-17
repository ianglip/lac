// Fuse TOCFL word list + CC-CEDICT + cjkvi-ids into committed seed JSON.
//   data/raw/tocfl.csv   — 6.7k leveled words (traditional, marked pinyin, level, glosses)
//   data/raw/cedict.txt  — canonical spaced numbered pinyin + Taiwan pr. annotations
//   data/raw/ids.txt     — character → component decomposition (ground truth)
// Output: data/seed/{words,chars,components,decomp}.json + a stdout report.
// Run: npx tsx scripts/ingest.ts
import fs from "node:fs";
import path from "node:path";
import {
  anyPinyinToZhuyin,
  normalizePinyin,
  numberedWordToMarked,
  pinyinToZhuyin,
} from "../shared/pinyin";

const RAW = path.join(import.meta.dirname, "..", "data", "raw");
const SEED = path.join(import.meta.dirname, "..", "data", "seed");

// ---------- CSV ----------
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// ---------- CEDICT ----------
type CedictEntry = { trad: string; pinyinNum: string; defs: string[]; taiwanPr: string | null };
const cedictByTrad = new Map<string, CedictEntry[]>();
{
  const lines = fs.readFileSync(path.join(RAW, "cedict.txt"), "utf8").split("\n");
  const re = /^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/\s*$/;
  for (const line of lines) {
    if (line.startsWith("#")) continue;
    const m = re.exec(line);
    if (!m) continue;
    const [, trad, , pinyinNum, defsRaw] = m;
    const defs = defsRaw!.split("/");
    const tw = /Taiwan pr\. \[([^\]]+)\]/.exec(defsRaw!);
    const entry: CedictEntry = {
      trad: trad!,
      pinyinNum: pinyinNum!,
      defs,
      taiwanPr: tw ? tw[1]! : null,
    };
    const list = cedictByTrad.get(trad!) ?? [];
    list.push(entry);
    cedictByTrad.set(trad!, list);
  }
}

// ---------- IDS ----------
const IDC = new Set("⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽⿾⿿");
function isCjk(cp: number): boolean {
  return (
    (cp >= 0x2e80 && cp <= 0x2eff) || // radicals supplement
    (cp >= 0x2f00 && cp <= 0x2fdf) || // Kangxi radicals
    (cp >= 0x3400 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x2ffff)
  );
}
const idsByChar = new Map<string, string>();
{
  const lines = fs.readFileSync(path.join(RAW, "ids.txt"), "utf8").split("\n");
  for (const line of lines) {
    if (line.startsWith("#")) continue;
    const cols = line.split("\t");
    if (cols.length < 3) continue;
    const ch = cols[1]!;
    const ids = cols[2]!.replace(/\[[A-Z]+\]/g, ""); // strip source tags
    if (!idsByChar.has(ch)) idsByChar.set(ch, ids);
  }
}
function decompose(ch: string): string[] {
  const ids = idsByChar.get(ch);
  if (!ids) return [];
  const comps: string[] = [];
  for (const c of ids) {
    if (IDC.has(c)) continue;
    const cp = c.codePointAt(0)!;
    if (!isCjk(cp)) continue;
    if (c === ch) continue; // atomic
    comps.push(c);
  }
  return comps;
}

// ---------- TOCFL words ----------
type WordOut = {
  trad: string;
  pinyin: string; // marked, spaced (Taiwan reading when annotated)
  zhuyin: string | null;
  gloss: string;
  data: Record<string, unknown>;
};

const norm = (p: string) => p.toLowerCase().replace(/[\s'’\-·]/g, "").normalize("NFC");

const rows = parseCsv(fs.readFileSync(path.join(RAW, "tocfl.csv"), "utf8")).slice(1);
const words: WordOut[] = [];
const oddWords: string[] = [];
let cedictMiss = 0;
let taiwanPrCount = 0;
const seenWord = new Set<string>();

for (const row of rows) {
  let [word, pinyinTocfl, otherPinyin, level, first, others] = [
    row[0] ?? "", row[1] ?? "", row[2] ?? "", row[3] ?? "", row[4] ?? "", row[5] ?? "",
  ];
  word = word.trim();
  const data: Record<string, unknown> = { tocflBand: Number(level) || undefined };

  // Normalize odd forms: "他們/她們" → primary + altForms; "小(姐)" → strip parens note.
  if (/[/／]/.test(word)) {
    const parts = word.split(/[/／]/).map((s) => s.trim()).filter(Boolean);
    word = parts[0]!;
    if (parts.length > 1) data.altForms = parts.slice(1);
    oddWords.push(row[0]!);
  }
  if (/[()（）]/.test(word)) {
    data.fullForm = word.replace(/[()（）]/g, "");
    word = word.replace(/[(（][^)）]*[)）]/g, "");
    oddWords.push(row[0]!);
  }
  if (!word || seenWord.has(word)) continue;
  seenWord.add(word);

  // Pick the CEDICT entry: exact marked-pinyin match > Taiwan pr. match > lowercase first > first.
  const entries = cedictByTrad.get(word) ?? [];
  const target = norm(pinyinTocfl);
  let chosen: CedictEntry | null = null;
  for (const e of entries) {
    const marked = numberedWordToMarked(e.pinyinNum);
    if (marked && norm(marked) === target) {
      chosen = e;
      break;
    }
  }
  if (!chosen) {
    for (const e of entries) {
      const tw = e.taiwanPr && numberedWordToMarked(e.taiwanPr);
      if (tw && norm(tw) === target) {
        chosen = e;
        break;
      }
    }
  }
  if (!chosen) chosen = entries.find((e) => /^[a-z]/.test(e.pinyinNum)) ?? entries[0] ?? null;

  let pinyinNum: string | null = null;
  if (chosen) {
    if (chosen.taiwanPr) {
      pinyinNum = chosen.taiwanPr;
      data.mainlandPr = numberedWordToMarked(chosen.pinyinNum) ?? chosen.pinyinNum;
      taiwanPrCount++;
    } else {
      pinyinNum = chosen.pinyinNum;
    }
  } else {
    cedictMiss++;
  }

  // With no CEDICT entry, fall back to TOCFL's own (unspaced) marked pinyin.
  const pinyinMarked = pinyinNum ? numberedWordToMarked(pinyinNum) : normalizePinyin(pinyinTocfl);
  const zhuyin = pinyinNum ? pinyinToZhuyin(pinyinNum) : anyPinyinToZhuyin(pinyinTocfl);
  if (otherPinyin) data.otherPinyin = otherPinyin;
  const senses = [
    ...(others ? others.split(",").map((s) => s.trim()).filter(Boolean) : []),
  ].slice(0, 6);
  if (senses.length) data.senses = senses;

  words.push({
    trad: word,
    pinyin: pinyinMarked ?? pinyinTocfl,
    zhuyin,
    gloss: first || (chosen?.defs[0] ?? ""),
    data,
  });
}

// ---------- chars & components ----------
type CharOut = WordOut; // same shape
const charBand = new Map<string, number>();
for (const w of words) {
  const band = (w.data.tocflBand as number | undefined) ?? 7;
  for (const c of [...w.trad]) {
    if (!isCjk(c.codePointAt(0)!)) continue;
    charBand.set(c, Math.min(charBand.get(c) ?? 99, band));
  }
}

function charEntry(ch: string): { pinyinNum: string | null; gloss: string; readings: string[] } {
  const entries = cedictByTrad.get(ch) ?? [];
  const lower = entries.filter((e) => /^[a-z]/.test(e.pinyinNum));
  const pick = lower[0] ?? entries[0] ?? null;
  return {
    pinyinNum: pick ? (pick.taiwanPr ?? pick.pinyinNum) : null,
    gloss: pick?.defs.find((d) => !d.startsWith("variant of") && !d.startsWith("old variant")) ?? pick?.defs[0] ?? "",
    readings: [...new Set(entries.map((e) => numberedWordToMarked(e.pinyinNum) ?? e.pinyinNum))],
  };
}

const chars: CharOut[] = [];
for (const [ch, band] of [...charBand.entries()].sort((a, b) => a[1] - b[1])) {
  const e = charEntry(ch);
  chars.push({
    trad: ch,
    pinyin: e.pinyinNum ? (numberedWordToMarked(e.pinyinNum) ?? "") : "",
    zhuyin: e.pinyinNum ? pinyinToZhuyin(e.pinyinNum) : null,
    gloss: e.gloss,
    data: { tocflBand: band, readings: e.readings },
  });
}

const decomp: Array<{ char: string; components: string[] }> = [];
const componentSet = new Set<string>();
for (const ch of charBand.keys()) {
  const comps = decompose(ch);
  if (comps.length === 0) continue;
  decomp.push({ char: ch, components: comps });
  for (const c of comps) if (!charBand.has(c)) componentSet.add(c);
}
const components: CharOut[] = [...componentSet].sort().map((ch) => {
  const e = charEntry(ch);
  return {
    trad: ch,
    pinyin: e.pinyinNum ? (numberedToMarkedSafe(e.pinyinNum) ?? "") : "",
    zhuyin: e.pinyinNum ? pinyinToZhuyin(e.pinyinNum) : null,
    gloss: e.gloss,
    data: {},
  };
});
function numberedToMarkedSafe(p: string): string | null {
  return numberedWordToMarked(p);
}

// ---------- write ----------
fs.mkdirSync(SEED, { recursive: true });
const write = (name: string, value: unknown) =>
  fs.writeFileSync(path.join(SEED, name), JSON.stringify(value, null, 1) + "\n");
write("words.json", words);
write("chars.json", chars);
write("components.json", components);
write("decomp.json", decomp);

const noZhuyinWords = words.filter((w) => !w.zhuyin);
console.log(`words:        ${words.length} (cedict miss: ${cedictMiss}, taiwan pr.: ${taiwanPrCount})`);
console.log(`chars:        ${chars.length}`);
console.log(`components:   ${components.length}`);
console.log(`decomp rows:  ${decomp.length}`);
console.log(`odd word forms normalized: ${oddWords.length} e.g. ${oddWords.slice(0, 8).join(" | ")}`);
console.log(`words missing zhuyin: ${noZhuyinWords.length} e.g. ${noZhuyinWords.slice(0, 10).map((w) => `${w.trad}(${w.pinyin})`).join(" ")}`);
