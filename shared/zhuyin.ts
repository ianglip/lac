// Zhuyin (ㄅㄆㄇㄈ, bopomofo): the 37 symbols, how each maps to the pinyin Ian
// already knows, the order they are taught in, and where each sits on the
// standard Taiwan (大千) keyboard. Pure data + small helpers, no dependencies.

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
