// Pinyin utilities: numbered ⇄ tone-marked conversion and deterministic
// pinyin → zhuyin (ㄅㄆㄇㄈ) mapping. Pure functions, no data dependencies.
//
// Conventions: numbered pinyin uses tones 1–5 (5 = neutral) and `u:` or `v`
// for ü (CC-CEDICT style). Zhuyin tones: 1 unmarked, ˊ ˇ ˋ suffixed, neutral ˙ prefixed.

const INITIALS = [
  "zh", "ch", "sh",
  "b", "p", "m", "f", "d", "t", "n", "l",
  "g", "k", "h", "j", "q", "x", "r", "z", "c", "s",
] as const;

const INITIAL_ZY: Record<string, string> = {
  b: "ㄅ", p: "ㄆ", m: "ㄇ", f: "ㄈ",
  d: "ㄉ", t: "ㄊ", n: "ㄋ", l: "ㄌ",
  g: "ㄍ", k: "ㄎ", h: "ㄏ",
  j: "ㄐ", q: "ㄑ", x: "ㄒ",
  zh: "ㄓ", ch: "ㄔ", sh: "ㄕ", r: "ㄖ",
  z: "ㄗ", c: "ㄘ", s: "ㄙ",
};

// Finals as they appear after an initial.
const FINAL_ZY: Record<string, string> = {
  a: "ㄚ", o: "ㄛ", e: "ㄜ", "ê": "ㄝ",
  ai: "ㄞ", ei: "ㄟ", ao: "ㄠ", ou: "ㄡ",
  an: "ㄢ", en: "ㄣ", ang: "ㄤ", eng: "ㄥ",
  ong: "ㄨㄥ", er: "ㄦ",
  i: "ㄧ", ia: "ㄧㄚ", ie: "ㄧㄝ", iao: "ㄧㄠ",
  iu: "ㄧㄡ", iou: "ㄧㄡ", ian: "ㄧㄢ", in: "ㄧㄣ",
  iang: "ㄧㄤ", ing: "ㄧㄥ", iong: "ㄩㄥ",
  u: "ㄨ", ua: "ㄨㄚ", uo: "ㄨㄛ", uai: "ㄨㄞ",
  ui: "ㄨㄟ", uei: "ㄨㄟ", uan: "ㄨㄢ", un: "ㄨㄣ", uen: "ㄨㄣ",
  uang: "ㄨㄤ", ueng: "ㄨㄥ",
  "ü": "ㄩ", "üe": "ㄩㄝ", "üan": "ㄩㄢ", "ün": "ㄩㄣ",
};

// Whole syllables with no (written) initial, plus interjection approximations.
const STANDALONE_ZY: Record<string, string> = {
  a: "ㄚ", o: "ㄛ", e: "ㄜ", "ê": "ㄝ",
  ai: "ㄞ", ei: "ㄟ", ao: "ㄠ", ou: "ㄡ",
  an: "ㄢ", en: "ㄣ", ang: "ㄤ", eng: "ㄥ", er: "ㄦ",
  yi: "ㄧ", ya: "ㄧㄚ", ye: "ㄧㄝ", yao: "ㄧㄠ", you: "ㄧㄡ",
  yan: "ㄧㄢ", yin: "ㄧㄣ", yang: "ㄧㄤ", ying: "ㄧㄥ", yong: "ㄩㄥ",
  wu: "ㄨ", wa: "ㄨㄚ", wo: "ㄨㄛ", wai: "ㄨㄞ", wei: "ㄨㄟ",
  wan: "ㄨㄢ", wen: "ㄨㄣ", wang: "ㄨㄤ", weng: "ㄨㄥ",
  yu: "ㄩ", yue: "ㄩㄝ", yuan: "ㄩㄢ", yun: "ㄩㄣ",
  yo: "ㄧㄛ", // 喲
  r: "ㄦ", m: "ㄇ", n: "ㄣ", ng: "ㄥ", hm: "ㄏㄇ", hng: "ㄏㄥ",
};

const ZHUYIN_TONE: Record<number, string> = { 1: "", 2: "ˊ", 3: "ˇ", 4: "ˋ", 5: "" };

// Tone-marked vowel → [base, tone]
const MARKED: Record<string, [string, number]> = {
  "ā": ["a", 1], "á": ["a", 2], "ǎ": ["a", 3], "à": ["a", 4],
  "ē": ["e", 1], "é": ["e", 2], "ě": ["e", 3], "è": ["e", 4],
  "ī": ["i", 1], "í": ["i", 2], "ǐ": ["i", 3], "ì": ["i", 4],
  "ō": ["o", 1], "ó": ["o", 2], "ǒ": ["o", 3], "ò": ["o", 4],
  "ū": ["u", 1], "ú": ["u", 2], "ǔ": ["u", 3], "ù": ["u", 4],
  "ǖ": ["ü", 1], "ǘ": ["ü", 2], "ǚ": ["ü", 3], "ǜ": ["ü", 4],
};

const TONE_VOWEL: Record<string, string[]> = {
  a: ["a", "ā", "á", "ǎ", "à"],
  e: ["e", "ē", "é", "ě", "è"],
  i: ["i", "ī", "í", "ǐ", "ì"],
  o: ["o", "ō", "ó", "ǒ", "ò"],
  u: ["u", "ū", "ú", "ǔ", "ù"],
  "ü": ["ü", "ǖ", "ǘ", "ǚ", "ǜ"],
};

export type Syllable = { base: string; tone: number };

/** Split pinyin into syllable parts: whitespace/apostrophe/hyphen separators,
 *  plus tone-digit boundaries for unspaced numbered forms ("zhao1ji2"). */
function splitParts(pinyin: string): string[] {
  return pinyin
    .split(/[\s'’-]+/)
    .flatMap((p) => p.split(/(?<=[1-5])(?=[a-zA-Zü])/))
    .filter(Boolean);
}

/** Parse one pinyin syllable in numbered ("xue2", "lu:4", "lv4") or
 *  tone-marked ("xué", "lǜ") form. Returns null if unparseable. */
export function parseSyllable(raw: string): Syllable | null {
  let s = raw.normalize("NFC").trim().toLowerCase();
  if (!s) return null;
  let tone: number | null = null;

  const digit = s.match(/([1-5])$/);
  if (digit) {
    tone = Number(digit[1]);
    s = s.slice(0, -1);
  }
  s = s.replace(/u:/g, "ü").replace(/v/g, "ü");

  let base = "";
  for (const ch of s) {
    const hit = MARKED[ch];
    if (hit) {
      if (tone === null) tone = hit[1];
      base += hit[0];
    } else {
      base += ch;
    }
  }
  if (!/^[a-zêü]+$/.test(base)) return null;
  return { base, tone: tone ?? 5 };
}

/** Convert one parsed syllable to zhuyin. Returns null for unmappable syllables. */
export function syllableToZhuyin(syl: Syllable): string | null {
  const { base, tone } = syl;
  let symbols: string | null = null;

  const standalone = STANDALONE_ZY[base];
  if (standalone !== undefined) {
    symbols = standalone;
  } else {
    let initial = "";
    for (const cand of INITIALS) {
      if (base.startsWith(cand)) {
        initial = cand;
        break;
      }
    }
    if (!initial) return null;
    let final = base.slice(initial.length);

    // After j/q/x, written u is actually ü.
    if ((initial === "j" || initial === "q" || initial === "x") && final.startsWith("u")) {
      final = "ü" + final.slice(1);
    }
    if (final === "i" && ["zh", "ch", "sh", "r", "z", "c", "s"].includes(initial)) {
      // zhi/chi/shi/ri/zi/ci/si: the initial alone carries the syllable.
      symbols = INITIAL_ZY[initial]!;
    } else if (final === "") {
      return null;
    } else {
      const f = FINAL_ZY[final];
      if (f === undefined) return null;
      symbols = INITIAL_ZY[initial]! + f;
    }
  }

  if (tone === 5) return "˙" + symbols;
  return symbols + ZHUYIN_TONE[tone]!;
}

/** Convert whole pinyin (numbered or marked, space/hyphen/apostrophe separated)
 *  to zhuyin syllables joined by spaces. Null if any syllable fails. */
export function pinyinToZhuyin(pinyin: string): string | null {
  const parts = splitParts(pinyin);
  if (parts.length === 0) return null;
  const out: string[] = [];
  for (const part of parts) {
    const syl = parseSyllable(part);
    if (!syl) return null;
    const zy = syllableToZhuyin(syl);
    if (!zy) return null;
    out.push(zy);
  }
  return out.join(" ");
}

/** Convert one numbered syllable to tone-marked display form ("xue2" → "xué").
 *  Preserves a leading capital ("Tai2" → "Tái"). */
export function numberedToMarked(raw: string): string | null {
  const capital = /^[A-Z]/.test(raw.trim());
  const syl = parseSyllable(raw);
  if (!syl) return null;
  const { base, tone } = syl;
  if (tone === 5) return applyCase(base, capital);
  let markIndex = -1;
  if (base.includes("a")) markIndex = base.indexOf("a");
  else if (base.includes("e")) markIndex = base.indexOf("e");
  else if (base.includes("ou")) markIndex = base.indexOf("o");
  else {
    for (let i = base.length - 1; i >= 0; i--) {
      if ("iouü".includes(base[i]!)) {
        markIndex = i;
        break;
      }
    }
  }
  if (markIndex < 0) return applyCase(base, capital);
  const vowel = base[markIndex]!;
  const marked = TONE_VOWEL[vowel]?.[tone];
  if (!marked) return applyCase(base, capital);
  return applyCase(base.slice(0, markIndex) + marked + base.slice(markIndex + 1), capital);
}

/** Whole-word numbered → marked ("xue2 xiao4" → "xué xiào"). Null on failure. */
export function numberedWordToMarked(pinyin: string): string | null {
  const parts = splitParts(pinyin);
  const out: string[] = [];
  for (const part of parts) {
    const m = numberedToMarked(part);
    if (m === null) return null;
    out.push(m);
  }
  return out.join(" ");
}

function applyCase(s: string, capital: boolean): string {
  return capital && s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Toneless, unspaced search key ("xué xiào" → "xuexiao"). Null if unparseable. */
export function plainPinyin(pinyin: string): string | null {
  const parts = splitParts(pinyin);
  if (parts.length === 0) return null;
  const out: string[] = [];
  for (const part of parts) {
    const syl = parseSyllable(part);
    if (syl) {
      out.push(syl.base.replace(/ü/g, "u"));
      continue;
    }
    const seg = segmentMarkedPinyin(part);
    if (!seg) return null;
    for (const s of seg) {
      const inner = parseSyllable(s);
      if (!inner) return null;
      out.push(inner.base.replace(/ü/g, "u"));
    }
  }
  return out.join("");
}

// ---------- Segmentation of unspaced tone-marked pinyin ("zhāojí" → ["zhāo","jí"]) ----------

let LEGAL_SYLLABLES: Set<string> | null = null;
function legalSyllables(): Set<string> {
  if (LEGAL_SYLLABLES) return LEGAL_SYLLABLES;
  const set = new Set<string>(Object.keys(STANDALONE_ZY));
  const finals = Object.keys(FINAL_ZY);
  for (const ini of INITIALS) {
    for (const fin of finals) {
      if (fin.startsWith("ü") && !["n", "l", "j", "q", "x"].includes(ini)) continue;
      set.add(ini + fin);
    }
    // Written u-forms after j/q/x (ju, que, xuan, jun …)
    if (ini === "j" || ini === "q" || ini === "x") {
      for (const f of ["u", "ue", "uan", "un"]) set.add(ini + f);
    }
  }
  LEGAL_SYLLABLES = set;
  return set;
}

/** Split an unspaced tone-marked pinyin word into syllables via greedy
 *  longest-match with backtracking. Returns marked syllables, or null. */
export function segmentMarkedPinyin(word: string): string[] | null {
  const src = word.normalize("NFC").toLowerCase().trim();
  if (!src) return null;
  let toneless = "";
  for (const ch of src) {
    const hit = MARKED[ch];
    toneless += hit ? hit[0] : ch;
  }
  if (!/^[a-zêü]+$/.test(toneless)) return null;
  const legal = legalSyllables();
  const maxLen = 6;
  const n = toneless.length;
  const memoFail = new Set<number>();

  function walk(pos: number): number[] | null {
    if (pos === n) return [];
    if (memoFail.has(pos)) return null;
    for (let len = Math.min(maxLen, n - pos); len >= 1; len--) {
      if (!legal.has(toneless.slice(pos, pos + len))) continue;
      const rest = walk(pos + len);
      if (rest) return [len, ...rest];
    }
    memoFail.add(pos);
    return null;
  }

  const lens = walk(0);
  if (!lens) return null;
  const out: string[] = [];
  let pos = 0;
  const chars = [...src];
  for (const len of lens) {
    out.push(chars.slice(pos, pos + len).join(""));
    pos += len;
  }
  return out;
}

/** pinyinToZhuyin that tolerates unspaced marked input ("zhāojí"). */
export function anyPinyinToZhuyin(pinyin: string): string | null {
  const direct = pinyinToZhuyin(pinyin);
  if (direct) return direct;
  const parts = pinyin.split(/[\s'’-]+/).filter(Boolean);
  const syls: string[] = [];
  for (const part of parts) {
    const seg = segmentMarkedPinyin(part);
    if (!seg) return null;
    syls.push(...seg);
  }
  return pinyinToZhuyin(syls.join(" "));
}

/** Normalize any pinyin (numbered/marked, spaced or not) to spaced marked form. */
export function normalizePinyin(pinyin: string): string | null {
  const parts = splitParts(pinyin);
  const syls: string[] = [];
  for (const part of parts) {
    const one = parseSyllable(part);
    if (one && syllableToZhuyin(one)) {
      syls.push(part);
      continue;
    }
    const seg = segmentMarkedPinyin(part);
    if (!seg) return null;
    syls.push(...seg);
  }
  const marked: string[] = [];
  for (const s of syls) {
    if (/[1-5]$/.test(s)) {
      const m = numberedToMarked(s);
      if (!m) return null;
      marked.push(m);
    } else marked.push(s.normalize("NFC"));
  }
  return marked.join(" ");
}
