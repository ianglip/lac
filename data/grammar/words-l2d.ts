// Reading and gloss corrections added while writing data/grammar/l2d.ts.
// Same format as the base table in words.ts: "pinyin|gloss", either side may be empty.
export const WORDS_2D: Record<string, string> = {
  份: "|(measure word: servings, portions)",
  右: "|right (side)",
  前: "|front; ahead",
  壞: "|broken; bad",
  三明治: "|sandwich",
  想法: "|idea; opinion",
};

/** Names whose pinyin keeps its capital letter. */
export const PROPER_2D: string[] = [];
