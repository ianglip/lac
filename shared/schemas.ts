// Pack / exercise schemas — the contract between the authored lessons, the
// mode builders, the D1 store and the session player. Every pack, authored or
// built, is validated against these.
import { z } from "zod";

/** One display token of Chinese text with tap-for-hint data. */
export const Token = z.object({
  t: z.string().min(1), // traditional text
  p: z.string().optional(), // tone-marked pinyin
  z: z.string().optional(), // zhuyin
  g: z.string().optional(), // short EN gloss
});
export type Token = z.infer<typeof Token>;

export const Sentence = z.object({
  tokens: z.array(Token).min(1),
  en: z.string(),
  audio: z.string().optional(), // R2 key, normal speed
  audioSlow: z.string().optional(), // R2 key, 0.7×
});
export type Sentence = z.infer<typeof Sentence>;

/** How many attested images exist per ancient script form for a character.
 *  Image n of a form is served at /api/glyph/<char>/<form>/<n>, n < count. */
export const Forms = z.object({
  oracle: z.number().int().min(0).default(0), // 甲骨文
  bronze: z.number().int().min(0).default(0), // 金文
  seal: z.number().int().min(0).default(0), // 篆書
  clerical: z.number().int().min(0).default(0), // 隸書
});
export type Forms = z.infer<typeof Forms>;
/** Oldest first — the order of the evolution strip. */
export const ANCIENT_FORMS = ["oracle", "bronze", "seal", "clerical"] as const;
export type AncientForm = (typeof ANCIENT_FORMS)[number];

/** A glyph shown large: a modern character / radical / zhuyin symbol, or one
 *  attested ancient form of a character. */
export const Glyph = z.object({
  c: z.string().min(1), // the modern character this is (also the lookup key for ancient forms)
  form: z.enum(["modern", "oracle", "bronze", "seal", "clerical"]).default("modern"),
  n: z.number().int().min(0).default(0), // which attested variant, for ancient forms
});
export type Glyph = z.infer<typeof Glyph>;

/** What a component contributes to a character. */
export const ComponentRole = z.enum([
  "semantic", // carries meaning (the radical, usually)
  "phonetic", // carries sound
  "iconic", // depicts the thing itself (pictographs, ideographs)
  "form", // shape only: remnant, distinguishing mark, unknown
]);
export type ComponentRole = z.infer<typeof ComponentRole>;

/** One face in a `pick` exercise — the thing asked about, or an option. */
export const PickFace = z.object({
  text: z.string().optional(), // plain label ("water", "shuǐ")
  glyph: Glyph.optional(), // big glyph (modern or ancient form)
  token: Token.optional(), // Chinese with its reading (shown per the reading setting)
  sub: z.string().optional(), // small caption underneath
  hideReading: z.boolean().optional(), // suppress token reading (it would give the answer away)
  highlight: z.boolean().optional(), // modern glyph: draw it with its radical strokes highlighted
});
export type PickFace = z.infer<typeof PickFace>;

const base = {
  id: z.string(), // stable within the pack
  itemIds: z.array(z.number().int()).default([]), // SRS attribution
};

export const Exercise = z.discriminatedUnion("type", [
  // Read the Chinese sentence, assemble the English translation from a word bank.
  z.object({
    ...base,
    type: z.literal("translate_to_en"),
    sentence: Sentence,
    bank: z.array(z.string()).min(2),
    answer: z.array(z.string()).min(1), // ordered words from bank
  }),
  // Read the English, assemble the Chinese from token tiles.
  z.object({
    ...base,
    type: z.literal("translate_to_zh"),
    sentence: Sentence, // canonical answer sentence (also carries audio)
    bank: z.array(Token).min(2), // includes distractor tiles
    // Other correct sentences (Chinese text). Optional 的 and a fronted time word
    // are already accepted without listing them (shared/answers.ts).
    accept: z.array(z.string()).optional(),
  }),
  // Hear the audio, assemble what was said.
  z.object({
    ...base,
    type: z.literal("listen_tiles"),
    sentence: Sentence,
    bank: z.array(Token).min(2),
  }),
  // Fill the blank.
  z.object({
    ...base,
    type: z.literal("cloze"),
    sentence: Sentence,
    blankIndex: z.number().int().min(0),
    options: z.array(Token).min(2),
    answer: z.string(), // trad text of correct option
  }),
  // Match Chinese ↔ English pairs.
  z.object({
    ...base,
    type: z.literal("match_pairs"),
    pairs: z.array(z.object({ zh: Token, en: z.string() })).min(3).max(6),
  }),
  // Retired: say the sentence aloud. Kept so archived lessons still parse; the
  // player drops these (Ian practises speaking with people, not the app).
  z.object({
    ...base,
    type: z.literal("speak"),
    sentence: Sentence,
  }),
  // Auto-buildable review: what does this word mean?
  z.object({
    ...base,
    type: z.literal("choice_gloss"),
    word: Token,
    audio: z.string().optional(),
    options: z.array(z.string()).min(2).max(5),
    answer: z.string(),
  }),
  // Auto-buildable review: which word means this?
  z.object({
    ...base,
    type: z.literal("choice_word"),
    gloss: z.string(),
    options: z.array(Token).min(2).max(5),
    answer: z.string(), // trad of correct option
  }),
  // Draw the character with correct strokes (hanzi-writer quiz).
  z.object({
    ...base,
    type: z.literal("write_char"),
    char: z.string().min(1),
    p: z.string().optional(),
    z: z.string().optional(),
    gloss: z.string().optional(),
  }),
  // Teaching card: how a word sounds, before anything drills it.
  z.object({
    ...base,
    type: z.literal("sound_card"),
    word: Token, // t + tone-marked pinyin + zhuyin + gloss
    chars: z.array(Token).default([]), // per-character readings for multi-char words
    note: z.string().optional(), // tone sandhi, Taiwan reading, look-alike warning
    audio: z.string().optional(),
    audioSlow: z.string().optional(),
  }),
  // Audio-first drill: hear it, pick what it was (tone, syllable, or word).
  z.object({
    ...base,
    type: z.literal("listen_choice"),
    prompt: z.string(), // "Which tone did you hear?"
    text: z.string(), // what gets spoken (hidden until answered)
    reveal: z.string().optional(), // shown with the answer: "馬 mǎ — horse"
    options: z.array(z.string()).min(2).max(5),
    answer: z.string(),
    audio: z.string().optional(),
    audioSlow: z.string().optional(),
  }),
  // Teaching card: character etymology / component breakdown.
  z.object({
    ...base,
    type: z.literal("etym_card"),
    char: z.string().min(1),
    meaning: z.string(),
    components: z.array(
      z.object({
        c: z.string(),
        role: ComponentRole,
        gloss: z.string(),
      }),
    ),
    story: z.string(),
    storyKind: z.enum(["attested", "mnemonic"]),
    // v2 (all optional so cards written before them stay valid):
    p: z.string().optional(),
    z: z.string().optional(),
    etymType: z.enum(["pictograph", "ideograph", "phonosemantic", "other"]).optional(),
    forms: Forms.optional(), // ancient forms to show in the evolution strip
    simp: z.string().optional(), // simplified form, when it differs
  }),
  // Teaching card: grammar pattern / Taiwan-usage accelerator.
  z.object({
    ...base,
    type: z.literal("pattern_card"),
    title: z.string(),
    explanation: z.string(),
    examples: z.array(Sentence).min(1).max(4),
  }),
  // Generic multiple choice: one stem, several faces, one right answer.
  // Radical, zhuyin, origin and simplified→traditional drills are all `pick`s.
  z.object({
    ...base,
    type: z.literal("pick"),
    prompt: z.string(), // instruction line: "Which radical is in this character?"
    stem: PickFace.optional(), // the thing being asked about
    say: z.string().optional(), // Chinese text spoken when shown (audio-first drills)
    options: z.array(PickFace).min(2).max(6),
    answer: z.number().int().min(0), // index into options
    explain: z.string().optional(), // shown once answered
    layout: z.enum(["list", "grid"]).default("list"),
  }),
  // Teaching card: one Kangxi radical — meaning, variant forms, where it sits,
  // where it came from, and characters that carry it.
  z.object({
    ...base,
    type: z.literal("radical_card"),
    radical: z.string().min(1), // canonical glyph: 水
    n: z.number().int().min(1).max(214), // Kangxi number
    variants: z.array(z.string()).default([]), // 氵 氺
    meaning: z.string(),
    p: z.string().optional(), // the radical's own reading
    z: z.string().optional(),
    strokes: z.number().int().optional(),
    position: z.string().optional(), // "left side", "top" …
    note: z.string().optional(), // origin / how to spot it
    forms: Forms.optional(), // ancient forms of the radical
    examples: z
      .array(z.object({ char: Token, as: z.string().optional() })) // `as`: the variant used in this character
      .max(6)
      .default([]),
  }),
  // Assemble a character from component tiles (or a word from characters).
  z.object({
    ...base,
    type: z.literal("build_char"),
    level: z.enum(["char", "word"]).default("char"),
    target: Token, // what gets built — revealed once checked
    clue: z.string(), // "mother — sounds like 馬 mǎ"
    parts: z
      .array(z.object({ c: z.string(), role: ComponentRole.optional(), gloss: z.string().optional() }))
      .min(2)
      .max(4), // the right pieces, in writing order
    bank: z.array(z.string()).min(3), // tiles, distractors included
  }),
  // Type the zhuyin for what is shown or heard, on the Taiwan (大千) layout.
  z.object({
    ...base,
    type: z.literal("zhuyin_type"),
    word: Token, // the word or character (its reading stays hidden until checked)
    answer: z.string(), // zhuyin, syllables space-separated: "ㄒㄧㄝˋ ㄒㄧㄝ˙"
    say: z.boolean().default(true), // speak the word when shown
    showWord: z.boolean().default(true), // false = audio only
  }),
]);
export type Exercise = z.infer<typeof Exercise>;

export const Pack = z.object({
  version: z.literal(1),
  // lesson: authored, stored · topic: archived generated lessons · review /
  // placement: stored sessions · drill: built on demand by a mode, never stored
  kind: z.enum(["lesson", "topic", "review", "placement", "drill"]),
  title: z.string(),
  topic: z.string().optional(),
  exercises: z.array(Exercise).min(1),
});
export type Pack = z.infer<typeof Pack>;

/** items.data JSON payload. */
export const ItemData = z
  .object({
    pos: z.string().optional(),
    senses: z.array(z.string()).optional(),
    tocflBand: z.number().int().min(1).max(7).optional(),
    tags: z.array(z.string()).optional(),
    taiwanPr: z.string().optional(), // Taiwan pronunciation when it differs (e.g. 垃圾 lèsè)
    taiwanNote: z.string().optional(),
    simp: z.string().optional(), // simplified form, only when it differs from trad
    radical: z.number().int().optional(), // chars: Kangxi radical number
    strokes: z.number().int().optional(), // chars: total strokes
    etym: z
      .object({
        type: z.enum(["pictograph", "ideograph", "phonosemantic", "other"]).optional(),
        hint: z.string().optional(), // one-line origin ("Pictograph of a horse.")
        forms: Forms.optional(),
      })
      .optional(),
    // chars: the parts the character was built from, by origin (may differ from the visible shape: 明 = 囧 + 月)
    parts: z.array(z.object({ c: z.string(), role: ComponentRole, note: z.string().optional() })).optional(),
    variantOf: z.string().optional(), // components: the radical this is a positional form of (氵 → 水)
    tbcl: z.number().int().min(1).max(7).optional(), // words: level in Taiwan's official TBCL list
    rank: z.number().int().optional(), // words: frequency rank in the NAER corpus (1 = commonest)
    // radicals
    n: z.number().int().optional(), // Kangxi number (radicals), TBCL number (patterns)
    variants: z.array(z.string()).optional(), // 水 → 氵 氺
    term: z.string().nullable().optional(), // everyday name of the component, e.g. 三點水
    count: z.number().int().optional(), // characters in the app filed under this radical
    examples: z.array(z.string()).optional(), // radicals: characters; patterns: example sentences
    // patterns (grammar points)
    level: z.number().int().optional(), // TBCL level 1–3
    star: z.boolean().optional(), // the level's second half (第1*級)
    stage: z.string().optional(),
  })
  .passthrough();
export type ItemData = z.infer<typeof ItemData>;
