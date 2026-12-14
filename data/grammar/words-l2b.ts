// Reading and gloss corrections added while writing data/grammar/l2b.ts.
// Same format as the base table in words.ts: "pinyin|gloss", either side may be empty.
export const WORDS_2B: Record<string, string> = {
  他: "|he; him",
  爸爸: "|dad",
  媽媽: "|mom",
  咖啡: "|coffee",
  啤酒: "|beer",
  足球: "|soccer",
  做: "|to do; to make",
  晚餐: "|dinner",
  有錢: "|rich",
  夠: "|enough",
  車站: "|station",
  餓: "|hungry",
  聲音: "|sound; voice",
  錢包: "|wallet",
  謝謝: "|thank you",
  睡覺: "|to sleep",
  唱歌: "|to sing",
  照相: "|to take a photo",
  上課: "|to have class; in class",
  外套: "|jacket; coat",
};

/** Names whose pinyin keeps its capital letter. */
export const PROPER_2B: string[] = [];
