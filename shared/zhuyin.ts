// Zhuyin (ㄅㄆㄇㄈ, bopomofo): the 37 symbols, how each maps to the pinyin Ian
// already knows, the order they are taught in, and where each sits on the
// standard Taiwan (大千) keyboard — plus the pure logic the Zhuyin mode runs on:
// syllable parsing, answer checking, the typing buffer, zhuyin → pinyin and
// near-miss spellings. No dependencies beyond shared/pinyin.
import { numberedToMarked } from "./pinyin";

export type ZhuyinKind = "initial" | "medial" | "final";

export type ZhuyinSymbol = {
  s: string; // the symbol
  pinyin: string; // its pinyin spelling (as an initial / final)
  kind: ZhuyinKind;
  group: number; // teaching group, 1-based (see ZHUYIN_GROUPS)
  key: string; // key on the 大千 layout (a US-QWERTY key)
  example: { t: string; p: string; g: string }; // a common word that starts with / uses it
  note?: string; // the trap, when the mapping to pinyin is not one-to-one
};

export const ZHUYIN_GROUPS: Array<{ n: number; title: string; hint: string }> = [
  { n: 1, title: "ㄅㄆㄇㄈ", hint: "lips: b p m f" },
  { n: 2, title: "ㄉㄊㄋㄌ", hint: "tongue tip: d t n l" },
  { n: 3, title: "ㄍㄎㄏ", hint: "back of the mouth: g k h" },
  { n: 4, title: "ㄐㄑㄒ", hint: "flat tongue: j q x" },
  { n: 5, title: "ㄓㄔㄕㄖ", hint: "curled tongue: zh ch sh r" },
  { n: 6, title: "ㄗㄘㄙ", hint: "teeth: z c s" },
  { n: 7, title: "ㄧㄨㄩ", hint: "the three glides: i u ü" },
  { n: 8, title: "ㄚㄛㄜㄝ", hint: "simple vowels: a o e ê" },
  { n: 9, title: "ㄞㄟㄠㄡ", hint: "double vowels: ai ei ao ou" },
  { n: 10, title: "ㄢㄣㄤㄥㄦ", hint: "nasal endings and er: an en ang eng er" },
];

const sym = (
  s: string,
  pinyin: string,
  kind: ZhuyinKind,
  group: number,
  key: string,
  t: string,
  p: string,
  g: string,
  note?: string,
): ZhuyinSymbol => ({ s, pinyin, kind, group, key, example: { t, p, g }, ...(note ? { note } : {}) });

export const ZHUYIN: ZhuyinSymbol[] = [
  sym("ㄅ", "b", "initial", 1, "1", "爸", "bà", "dad"),
  sym("ㄆ", "p", "initial", 1, "q", "怕", "pà", "to fear"),
  sym("ㄇ", "m", "initial", 1, "a", "媽", "mā", "mum"),
  sym("ㄈ", "f", "initial", 1, "z", "飯", "fàn", "rice, meal"),
  sym("ㄉ", "d", "initial", 2, "2", "大", "dà", "big"),
  sym("ㄊ", "t", "initial", 2, "w", "他", "tā", "he"),
  sym("ㄋ", "n", "initial", 2, "s", "你", "nǐ", "you"),
  sym("ㄌ", "l", "initial", 2, "x", "來", "lái", "to come"),
  sym("ㄍ", "g", "initial", 3, "e", "哥", "gē", "older brother"),
  sym("ㄎ", "k", "initial", 3, "d", "看", "kàn", "to look"),
  sym("ㄏ", "h", "initial", 3, "c", "好", "hǎo", "good"),
  sym("ㄐ", "j", "initial", 4, "r", "家", "jiā", "home"),
  sym("ㄑ", "q", "initial", 4, "f", "七", "qī", "seven"),
  sym("ㄒ", "x", "initial", 4, "v", "小", "xiǎo", "small"),
  sym("ㄓ", "zh", "initial", 5, "5", "中", "zhōng", "middle", "Alone it is the whole syllable zhi (知 ㄓ)."),
  sym("ㄔ", "ch", "initial", 5, "t", "吃", "chī", "to eat", "Alone it is the whole syllable chi (吃 ㄔ)."),
  sym("ㄕ", "sh", "initial", 5, "g", "是", "shì", "to be", "Alone it is the whole syllable shi (是 ㄕˋ)."),
  sym("ㄖ", "r", "initial", 5, "b", "人", "rén", "person", "Alone it is the whole syllable ri (日 ㄖˋ)."),
  sym("ㄗ", "z", "initial", 6, "y", "在", "zài", "at", "Alone it is the whole syllable zi (字 ㄗˋ)."),
  sym("ㄘ", "c", "initial", 6, "h", "菜", "cài", "dish, vegetable", "Alone it is the whole syllable ci (次 ㄘˋ)."),
  sym("ㄙ", "s", "initial", 6, "n", "三", "sān", "three", "Alone it is the whole syllable si (四 ㄙˋ)."),
  sym("ㄧ", "i", "medial", 7, "u", "一", "yī", "one", "Written yi / y- in pinyin when it starts a syllable."),
  sym("ㄨ", "u", "medial", 7, "j", "五", "wǔ", "five", "Written wu / w- in pinyin when it starts a syllable."),
  sym("ㄩ", "ü", "medial", 7, "m", "魚", "yú", "fish", "Pinyin hides the dots: yu, and u after j q x (去 ㄑㄩˋ qù)."),
  sym("ㄚ", "a", "final", 8, "8", "八", "bā", "eight"),
  sym("ㄛ", "o", "final", 8, "i", "我", "wǒ", "I", "ㄨㄛ is pinyin uo — or just o after b p m f (波 ㄅㄛ)."),
  sym("ㄜ", "e", "final", 8, "k", "喝", "hē", "to drink"),
  sym("ㄝ", "ê", "final", 8, ",", "謝", "xiè", "to thank", "The e of ie and üe (謝 ㄒㄧㄝˋ, 學 ㄒㄩㄝˊ)."),
  sym("ㄞ", "ai", "final", 9, "9", "愛", "ài", "to love"),
  sym("ㄟ", "ei", "final", 9, "o", "黑", "hēi", "black", "ㄨㄟ is pinyin ui (對 ㄉㄨㄟˋ duì)."),
  sym("ㄠ", "ao", "final", 9, "l", "貓", "māo", "cat"),
  sym("ㄡ", "ou", "final", 9, ".", "狗", "gǒu", "dog", "ㄧㄡ is pinyin iu (六 ㄌㄧㄡˋ liù)."),
  sym("ㄢ", "an", "final", 10, "0", "山", "shān", "mountain"),
  sym("ㄣ", "en", "final", 10, "p", "很", "hěn", "very", "ㄧㄣ is in, ㄨㄣ is un, ㄩㄣ is ün."),
  sym("ㄤ", "ang", "final", 10, ";", "忙", "máng", "busy"),
  sym("ㄥ", "eng", "final", 10, "/", "冷", "lěng", "cold", "ㄧㄥ is ing, ㄨㄥ is ong, ㄩㄥ is iong."),
  sym("ㄦ", "er", "final", 10, "-", "二", "èr", "two"),
];

/** Tone marks. First tone is unmarked (the space bar on the keyboard). */
export const ZHUYIN_TONES: Array<{ tone: number; mark: string; key: string; name: string }> = [
  { tone: 1, mark: "", key: " ", name: "1st tone — no mark" },
  { tone: 2, mark: "ˊ", key: "6", name: "2nd tone" },
  { tone: 3, mark: "ˇ", key: "3", name: "3rd tone" },
  { tone: 4, mark: "ˋ", key: "4", name: "4th tone" },
  { tone: 5, mark: "˙", key: "7", name: "neutral — the dot goes in front" },
];

/** The 大千 layout, row by row, as it appears on a Taiwan keyboard. */
export const ZHUYIN_KEY_ROWS: string[][] = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", ";"],
  ["z", "x", "c", "v", "b", "n", "m", ",", ".", "/"],
];

const BY_KEY = new Map<string, string>([
  ...ZHUYIN.map((z) => [z.key, z.s] as [string, string]),
  ...ZHUYIN_TONES.filter((t) => t.mark).map((t) => [t.key, t.mark] as [string, string]),
]);
const BY_SYMBOL = new Map<string, ZhuyinSymbol>(ZHUYIN.map((z) => [z.s, z]));

/** What a physical key types on the 大千 layout (undefined for unmapped keys). */
export function zhuyinForKey(key: string): string | undefined {
  return BY_KEY.get(key.toLowerCase());
}

export function zhuyinSymbol(s: string): ZhuyinSymbol | undefined {
  return BY_SYMBOL.get(s);
}

// ---------- items ----------

/** The symbols are items of kind `zhuyin`, ids 21001–21037 in ZHUYIN order (data/seed/ids.lock.json). */
export const ZHUYIN_ID_BASE = 21001;
const INDEX = new Map<string, number>(ZHUYIN.map((z, i) => [z.s, i]));

export function zhuyinItemId(s: string): number | undefined {
  const i = INDEX.get(s);
  return i === undefined ? undefined : ZHUYIN_ID_BASE + i;
}

/** The distinct symbols in a zhuyin string, in order of first appearance (tone marks and spaces dropped). */
export function symbolsOf(text: string): string[] {
  const out: string[] = [];
  for (const ch of text) if (INDEX.has(ch) && !out.includes(ch)) out.push(ch);
  return out;
}

/** Item ids of the symbols a zhuyin string is written with — what an exercise on it practises. */
export function zhuyinIds(text: string): number[] {
  return symbolsOf(text).map((s) => ZHUYIN_ID_BASE + INDEX.get(s)!);
}

export function symbolsInGroup(n: number): ZhuyinSymbol[] {
  return ZHUYIN.filter((z) => z.group === n);
}

/** How a symbol's sound is labelled for someone who reads pinyin. */
export function pinyinLabel(z: ZhuyinSymbol): { text: string; sub?: string } {
  const sub: Record<string, string> = {
    ㄧ: "yi · y-",
    ㄨ: "wu · w-",
    ㄩ: "yu",
    ㄝ: "the e of ie, üe",
    ㄛ: "as in wo, bo",
    ㄜ: "as in he, ge",
  };
  return sub[z.s] ? { text: z.pinyin, sub: sub[z.s] } : { text: z.pinyin };
}

/** Symbols a learner mixes up, by shape or by sound. Always the same kind, so
 *  swapping one for the other leaves a syllable well-formed. */
const CONFUSED_PAIRS: Array<[string, string]> = [
  ["ㄅ", "ㄉ"], ["ㄅ", "ㄎ"], ["ㄉ", "ㄌ"], ["ㄉ", "ㄊ"], ["ㄋ", "ㄌ"], ["ㄋ", "ㄉ"], ["ㄈ", "ㄏ"],
  ["ㄍ", "ㄑ"], ["ㄍ", "ㄎ"], ["ㄊ", "ㄒ"], ["ㄐ", "ㄑ"], ["ㄐ", "ㄓ"], ["ㄑ", "ㄔ"], ["ㄒ", "ㄕ"],
  ["ㄓ", "ㄗ"], ["ㄔ", "ㄘ"], ["ㄕ", "ㄙ"], ["ㄖ", "ㄌ"], ["ㄗ", "ㄘ"], ["ㄇ", "ㄈ"],
  ["ㄧ", "ㄩ"], ["ㄨ", "ㄩ"],
  ["ㄛ", "ㄜ"], ["ㄜ", "ㄝ"], ["ㄚ", "ㄛ"], ["ㄞ", "ㄟ"], ["ㄞ", "ㄢ"], ["ㄠ", "ㄡ"], ["ㄟ", "ㄝ"],
  ["ㄢ", "ㄤ"], ["ㄣ", "ㄥ"], ["ㄢ", "ㄣ"], ["ㄤ", "ㄥ"], ["ㄡ", "ㄛ"], ["ㄦ", "ㄜ"],
];
const CONFUSED = new Map<string, string[]>();
for (const [a, b] of CONFUSED_PAIRS) {
  CONFUSED.set(a, [...(CONFUSED.get(a) ?? []), b]);
  CONFUSED.set(b, [...(CONFUSED.get(b) ?? []), a]);
}

/** Symbols easily taken for `s`, most confusable first. */
export function confusedWith(s: string): string[] {
  return CONFUSED.get(s) ?? [];
}

// ---------- syllables ----------

export type Tone = 1 | 2 | 3 | 4 | 5;
export const TONE_MARK: Record<Tone, string> = { 1: "", 2: "ˊ", 3: "ˇ", 4: "ˋ", 5: "˙" };
const MARK_TONE = new Map<string, Tone>([
  ["ˉ", 1], // an explicit first-tone mark is tolerated
  ["ˊ", 2],
  ["ˇ", 3],
  ["ˋ", 4],
  ["˙", 5],
  ["·", 5],
]);
const NEUTRAL = new Set(["˙", "·"]);

export type ZhuyinDraft = { initial: string; medial: string; final: string };
export type ZhuyinSyllable = ZhuyinDraft & { tone: Tone };

const emptyDraft = (): ZhuyinDraft => ({ initial: "", medial: "", final: "" });
export const draftText = (d: ZhuyinDraft): string => d.initial + d.medial + d.final;
export const draftEmpty = (d: ZhuyinDraft): boolean => draftText(d) === "";

/** A syllable the way this app's data writes it: tone mark last, first tone
 *  unmarked, the neutral-tone dot in front. */
export function formatZhuyinSyllable(s: ZhuyinSyllable): string {
  const body = draftText(s);
  return s.tone === 5 ? "˙" + body : body + TONE_MARK[s.tone];
}

/** Parse one syllable: at most one initial, medial and final, in that order,
 *  then the tone (a neutral dot may come before or after). Null when malformed. */
export function parseZhuyinSyllable(raw: string): ZhuyinSyllable | null {
  let chars = [...raw.trim()];
  let tone: Tone | null = null;
  if (chars.length > 0 && NEUTRAL.has(chars[0]!)) {
    tone = 5;
    chars = chars.slice(1);
  }
  const last = chars[chars.length - 1];
  if (last !== undefined && MARK_TONE.has(last)) {
    if (tone !== null) return null; // two tones
    tone = MARK_TONE.get(last)!;
    chars = chars.slice(0, -1);
  }
  const d = emptyDraft();
  for (const ch of chars) {
    const z = BY_SYMBOL.get(ch);
    if (!z || !fits(d, z.kind)) return null;
    d[z.kind] = ch;
  }
  if (draftEmpty(d)) return null;
  return { ...d, tone: tone ?? 1 };
}

/** Whether a symbol of `kind` can still be written after what the draft holds. */
function fits(d: ZhuyinDraft, kind: ZhuyinKind): boolean {
  if (kind === "initial") return draftEmpty(d);
  if (kind === "medial") return !d.medial && !d.final;
  return !d.final;
}

/**
 * Split zhuyin text into syllables in canonical form. Spaces are optional:
 * a tone mark ends a syllable, and so does a symbol that cannot continue the
 * current one (ㄊㄚㄇㄣ → ㄊㄚ ㄇㄣ). A neutral dot belongs to the syllable it
 * touches — in front as in this app's data, or behind it. Anything that is
 * not zhuyin, and a tone mark with no syllable to sit on, is kept as its own
 * chunk so it can never compare equal to a real answer.
 */
export function splitZhuyin(text: string): string[] {
  const out: string[] = [];
  const chars = [...text.normalize("NFC")];
  let d = emptyDraft();
  let dot = false; // a neutral dot waiting for its syllable
  let junk = "";
  const flush = (tone?: Tone) => {
    if (!draftEmpty(d)) out.push(formatZhuyinSyllable({ ...d, tone: tone ?? (dot ? 5 : 1) }));
    else if (dot) out.push("˙");
    d = emptyDraft();
    dot = false;
  };
  const flushJunk = () => {
    if (junk) out.push(junk);
    junk = "";
  };
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const z = BY_SYMBOL.get(ch);
    if (z) {
      flushJunk();
      if (!fits(d, z.kind)) flush();
      d[z.kind] = ch;
    } else if (/\s/.test(ch)) {
      flushJunk();
      flush();
    } else if (NEUTRAL.has(ch)) {
      flushJunk();
      const next = chars[i + 1];
      const trailing = !draftEmpty(d) && !dot && (next === undefined || /\s/.test(next));
      if (trailing) flush(5);
      else {
        flush();
        dot = true;
      }
    } else if (MARK_TONE.has(ch)) {
      flushJunk();
      if (!draftEmpty(d) && !dot) flush(MARK_TONE.get(ch)!);
      else {
        flush();
        out.push(ch);
      }
    } else {
      flush();
      junk += ch;
    }
  }
  flushJunk();
  flush();
  return out;
}

/** Canonical spelling: syllables separated by one space. */
export const normalizeZhuyin = (text: string): string => splitZhuyin(text).join(" ");

export type SyllableCheck = {
  expected: string | null; // null: an extra syllable was typed
  given: string | null; // null: this syllable is missing
  ok: boolean;
  bodyOk: boolean; // the symbols are right
  toneOk: boolean; // the tone is right
};
export type ZhuyinCheck = { correct: boolean; syllables: SyllableCheck[] };

/** Compare a typed answer with the expected zhuyin, syllable by syllable.
 *  Spacing and which side the neutral dot sits on do not matter; symbols,
 *  their order and every tone do. */
export function checkZhuyin(given: string, answer: string): ZhuyinCheck {
  const want = splitZhuyin(answer);
  const got = splitZhuyin(given);
  const syllables: SyllableCheck[] = [];
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    const e = want[i] ?? null;
    const g = got[i] ?? null;
    const pe = e ? parseZhuyinSyllable(e) : null;
    const pg = g ? parseZhuyinSyllable(g) : null;
    const bodyOk = !!pe && !!pg && draftText(pe) === draftText(pg);
    const toneOk = !!pe && !!pg && pe.tone === pg.tone;
    syllables.push({ expected: e, given: g, ok: e !== null && e === g, bodyOk, toneOk });
  }
  return { correct: syllables.length > 0 && syllables.every((s) => s.ok), syllables };
}

// ---------- typing ----------

/** What has been typed: finished syllables, and the one being written. */
export type ZhuyinBuffer = { done: string[]; cur: ZhuyinDraft };
export const emptyBuffer = (): ZhuyinBuffer => ({ done: [], cur: emptyDraft() });

/**
 * Feed one keystroke: a symbol, a tone mark, or " " (first tone). As on a real
 * 大千 keyboard a symbol goes into its own slot — initial, medial or final —
 * replacing what was there, and a tone finishes the syllable. `max` caps the
 * number of syllables.
 */
export function bufferInput(buf: ZhuyinBuffer, input: string, max = Infinity): ZhuyinBuffer {
  const z = BY_SYMBOL.get(input);
  if (z) {
    if (buf.done.length >= max) return buf;
    return { done: buf.done, cur: { ...buf.cur, [z.kind]: input } };
  }
  const tone = input === " " ? 1 : MARK_TONE.get(input);
  if (!tone || draftEmpty(buf.cur)) return buf;
  return { done: [...buf.done, formatZhuyinSyllable({ ...buf.cur, tone })], cur: emptyDraft() };
}

/** Backspace: drop the last symbol of the open syllable, else reopen the previous one without its tone. */
export function bufferBackspace(buf: ZhuyinBuffer): ZhuyinBuffer {
  const { cur } = buf;
  if (cur.final) return { done: buf.done, cur: { ...cur, final: "" } };
  if (cur.medial) return { done: buf.done, cur: { ...cur, medial: "" } };
  if (cur.initial) return { done: buf.done, cur: { ...cur, initial: "" } };
  const prev = buf.done[buf.done.length - 1];
  if (prev === undefined) return buf;
  const p = parseZhuyinSyllable(prev);
  return {
    done: buf.done.slice(0, -1),
    cur: p ? { initial: p.initial, medial: p.medial, final: p.final } : emptyDraft(),
  };
}

/** The typed text; a syllable still open counts as first tone. */
export function bufferText(buf: ZhuyinBuffer): string {
  return [...buf.done, ...(draftEmpty(buf.cur) ? [] : [draftText(buf.cur)])].join(" ");
}

const KEY_OF = new Map<string, string>([
  ...ZHUYIN.map((z) => [z.s, z.key] as [string, string]),
  ...ZHUYIN_TONES.map((t) => [t.mark, t.key] as [string, string]),
]);

/** The key that types a symbol or a tone mark ("" = first tone = the space bar). */
export function keyForZhuyin(s: string): string | undefined {
  return KEY_OF.get(s);
}

/** The keystrokes that type a zhuyin string: symbols in order, then the tone
 *  key — also for the neutral tone, whose dot is written in front but typed last. */
export function keysForZhuyin(text: string): string[] {
  const keys: string[] = [];
  for (const syl of splitZhuyin(text)) {
    const p = parseZhuyinSyllable(syl);
    if (!p) continue;
    for (const ch of draftText(p)) keys.push(KEY_OF.get(ch)!);
    keys.push(KEY_OF.get(TONE_MARK[p.tone])!);
  }
  return keys;
}

// ---------- zhuyin → pinyin ----------

const FINAL_PY: Record<string, string> = {
  ㄚ: "a", ㄛ: "o", ㄜ: "e", ㄝ: "ê", ㄞ: "ai", ㄟ: "ei", ㄠ: "ao", ㄡ: "ou",
  ㄢ: "an", ㄣ: "en", ㄤ: "ang", ㄥ: "eng", ㄦ: "er",
};
// Medial (+ final) after an initial — where pinyin drops or changes letters.
const RIME_PY: Record<string, string> = {
  ㄧ: "i", ㄧㄚ: "ia", ㄧㄛ: "io", ㄧㄝ: "ie", ㄧㄞ: "iai", ㄧㄠ: "iao", ㄧㄡ: "iu",
  ㄧㄢ: "ian", ㄧㄣ: "in", ㄧㄤ: "iang", ㄧㄥ: "ing",
  ㄨ: "u", ㄨㄚ: "ua", ㄨㄛ: "uo", ㄨㄞ: "uai", ㄨㄟ: "ui", ㄨㄢ: "uan", ㄨㄣ: "un",
  ㄨㄤ: "uang", ㄨㄥ: "ong",
  ㄩ: "ü", ㄩㄝ: "üe", ㄩㄢ: "üan", ㄩㄣ: "ün", ㄩㄥ: "iong",
};
// The same rimes with no initial: y-, w-, yu-.
const ALONE_PY: Record<string, string> = {
  ㄧ: "yi", ㄧㄚ: "ya", ㄧㄛ: "yo", ㄧㄝ: "ye", ㄧㄞ: "yai", ㄧㄠ: "yao", ㄧㄡ: "you",
  ㄧㄢ: "yan", ㄧㄣ: "yin", ㄧㄤ: "yang", ㄧㄥ: "ying",
  ㄨ: "wu", ㄨㄚ: "wa", ㄨㄛ: "wo", ㄨㄞ: "wai", ㄨㄟ: "wei", ㄨㄢ: "wan", ㄨㄣ: "wen",
  ㄨㄤ: "wang", ㄨㄥ: "weng",
  ㄩ: "yu", ㄩㄝ: "yue", ㄩㄢ: "yuan", ㄩㄣ: "yun", ㄩㄥ: "yong",
};
const WHOLE = new Set(["ㄓ", "ㄔ", "ㄕ", "ㄖ", "ㄗ", "ㄘ", "ㄙ"]); // zhi chi shi ri zi ci si

/** Toneless pinyin of a parsed syllable ("ㄌㄧㄡ" → "liu"), or null when it has no pinyin spelling. */
export function pinyinBase(s: ZhuyinDraft): string | null {
  const rime = s.medial ? RIME_PY[s.medial + s.final] : s.final ? FINAL_PY[s.final] : "";
  if (rime === undefined) return null;
  if (!s.initial) {
    if (s.medial) return ALONE_PY[s.medial + s.final] ?? null;
    return rime || null;
  }
  const ini = BY_SYMBOL.get(s.initial)!.pinyin;
  if (!rime) return WHOLE.has(s.initial) ? ini + "i" : null;
  if (s.final === "ㄦ") return null;
  if (s.medial === "ㄩ" && s.final !== "ㄥ") {
    if ("ㄐㄑㄒ".includes(s.initial)) return ini + rime.replace("ü", "u"); // ju, que, xuan
    if ("ㄋㄌ".includes(s.initial)) return ini + rime; // nü, lüe
    return null;
  }
  return ini + rime;
}

/** Tone-marked pinyin of one zhuyin syllable ("ㄌㄧㄡˋ" → "liù"). */
export function zhuyinSyllableToPinyin(syl: string): string | null {
  const p = parseZhuyinSyllable(syl);
  if (!p) return null;
  const base = pinyinBase(p);
  return base ? numberedToMarked(`${base}${p.tone}`) : null;
}

/** Tone-marked pinyin of zhuyin text, syllables space-separated. Null if any syllable has none. */
export function zhuyinToPinyin(text: string): string | null {
  const out: string[] = [];
  for (const syl of splitZhuyin(text)) {
    const p = zhuyinSyllableToPinyin(syl);
    if (!p) return null;
    out.push(p);
  }
  return out.length > 0 ? out.join(" ") : null;
}

// ---------- near misses ----------

/** Rough phonotactics: enough to keep made-up distractors looking like real syllables. */
export function plausibleSyllable(s: ZhuyinDraft): boolean {
  const { initial: i, medial: m, final: f } = s;
  if (pinyinBase(s) === null) return false;
  if (f === "ㄝ" && m !== "ㄧ" && m !== "ㄩ") return false;
  if (i && "ㄐㄑㄒ".includes(i) && m !== "ㄧ" && m !== "ㄩ") return false;
  if (i && "ㄍㄎㄏㄓㄔㄕㄖㄗㄘㄙ".includes(i) && (m === "ㄧ" || m === "ㄩ")) return false;
  if (i && "ㄅㄆㄇㄈ".includes(i) && (m === "ㄩ" || (m === "ㄨ" && f) || (i === "ㄈ" && m === "ㄧ"))) return false;
  if (m === "ㄩ" && f && !"ㄝㄢㄣㄥ".includes(f)) return false;
  if (m === "ㄧ" && f && !"ㄚㄝㄠㄡㄢㄣㄤㄥ".includes(f)) return false;
  if (m === "ㄨ" && f && !"ㄚㄛㄞㄟㄢㄣㄤㄥ".includes(f)) return false;
  return true;
}

/**
 * Wrong spellings a learner could take for `syl`: the same symbols under each
 * other tone, and one symbol swapped for a look-alike or sound-alike. All are
 * well-formed and different from `syl`; the order is fixed (callers pick by seed).
 */
export function nearMissSyllables(syl: string): { tones: string[]; swaps: string[] } {
  const p = parseZhuyinSyllable(syl);
  if (!p) return { tones: [], swaps: [] };
  const canon = formatZhuyinSyllable(p);
  const tones = ([1, 2, 3, 4, 5] as Tone[])
    .filter((t) => t !== p.tone)
    .map((tone) => formatZhuyinSyllable({ ...p, tone }));
  const swaps: string[] = [];
  for (const slot of ["initial", "medial", "final"] as const) {
    for (const other of confusedWith(p[slot])) {
      const cand = { ...p, [slot]: other };
      const text = formatZhuyinSyllable(cand);
      if (plausibleSyllable(cand) && text !== canon && !swaps.includes(text)) swaps.push(text);
    }
  }
  return { tones, swaps };
}

// ---------- the sprint ----------

/** The timed sprint, and what passing it takes. Passing unlocks zhuyin-only readings. */
export const ZHUYIN_SPRINT = { seconds: 60, passCorrect: 14, maxWrong: 2 } as const;

export function sprintPassed(correct: number, wrong: number): boolean {
  return correct >= ZHUYIN_SPRINT.passCorrect && wrong <= ZHUYIN_SPRINT.maxWrong;
}

// ---------- the path ----------

/** Steps after the ten symbol groups (`g1`…`g10`), in order. The sprint comes last. */
export const ZHUYIN_EXTRA_STEPS = ["tones", "rules", "words", "keys", "type"] as const;
export type ZhuyinStepId = `g${number}` | (typeof ZHUYIN_EXTRA_STEPS)[number] | "mix";

/** A step without symbols of its own counts as done once a run of it reaches this share right. */
export const ZHUYIN_STEP_PASS = 0.8;
