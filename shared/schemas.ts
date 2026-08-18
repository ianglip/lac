// Pack / exercise schemas — the contract between the generator, the D1 store,
// and the session player. Everything the LLM produces is validated against these.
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
  // Say the sentence aloud (STT-graded).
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
        role: z.enum(["semantic", "phonetic", "form"]),
        gloss: z.string(),
      }),
    ),
    story: z.string(),
    storyKind: z.enum(["attested", "mnemonic"]),
  }),
  // Teaching card: grammar pattern / Taiwan-usage accelerator.
  z.object({
    ...base,
    type: z.literal("pattern_card"),
    title: z.string(),
    explanation: z.string(),
    examples: z.array(Sentence).min(1).max(4),
  }),
]);
export type Exercise = z.infer<typeof Exercise>;

export const Pack = z.object({
  version: z.literal(1),
  kind: z.enum(["lesson", "topic", "review", "placement"]),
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
  })
  .passthrough();
export type ItemData = z.infer<typeof ItemData>;
