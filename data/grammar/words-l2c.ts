// Reading and gloss corrections added while writing data/grammar/l2c.ts.
// Same format as the base table in words.ts: "pinyin|gloss", either side may be empty.
export const WORDS_2C: Record<string, string> = {
  // Taiwan reads 期 in the second tone, as the lexicon's own 星期一 does.
  星期五: "xīng qí wǔ|Friday",
  過年: "|Lunar New Year; to celebrate it",
  店: "|shop; store",
  市場: "|market",
  先生: "|Mr.; sir; husband",
  阿姨: "|aunt; auntie",
  叔叔: "|uncle",
  晚: "|late; evening",
  辦法: "|way (to deal with something)",
  舒服: "|comfortable; feeling well",
  聰明: "|smart",
  可愛: "|cute",
  門口: "|doorway; entrance",
  生病: "|to be sick; to get sick",
  不見了: "|to be gone; to have disappeared",
};

/** Names whose pinyin keeps its capital letter. */
export const PROPER_2C: string[] = [];
