// Reading and gloss corrections added while writing data/grammar/l2a.ts.
// Same format as the base table in words.ts: "pinyin|gloss", either side may be empty.
export const WORDS_2A: Record<string, string> = {
  部: "|(measure word: films)",
  不用: "bù yòng|no need to; don't have to",
  黑: "|black",
  騎: "|to ride (a bike, a scooter)",
  謝謝: "|thank you",
  他: "|he; him",
  媽媽: "|mom",
  咖啡: "|coffee",
  洗手間: "|restroom",
  眼鏡: "|glasses",
  錢包: "|wallet",
  念書: "|to study",
  考試: "|exam; to take an exam",
  車站: "|station (train, bus)",
  上課: "|to have class; to be in class",
  下班: "|to get off work",
  游泳: "|to swim",
  感冒: "|to have a cold",
  照相: "|to take a photo",
  包子: "|steamed bun",
  輕: "|light (not heavy)",
  開車: "|to drive",
  吃飯: "|to eat (a meal)",
  說話: "|to talk",
};

/** Names whose pinyin keeps its capital letter. */
export const PROPER_2A: string[] = [];
