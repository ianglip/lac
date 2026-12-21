// Glossary words first used by the lessons of this unit. Same format as lib/glossary.ts.
import type { GlossaryEntry } from "../lib/glossary";

export default {
  // ----- 10 numbers and prices -----
  二: "two",
  四: "four",
  五: "five",
  百: "hundred",
  千: "thousand",
  錢: "money",
  一百: ["yì bǎi", "one hundred"],
  兩百: ["liǎng bǎi", "two hundred"],
  一百五: ["yì bǎi wǔ", "a hundred and fifty"],
  一千: ["yì qiān", "one thousand"],

  // ----- 11 measure words -----
  瓶: "bottle; a bottle of",
  張: "(measure word: flat things)",
  本: "(measure word: books)",
  件: "(measure word: clothes)",
  飯: "rice; meal",
  麵: "noodles",
  湯: ["tāng", "soup"],
  牛奶: "milk",
  衣服: "clothes",
  書: "book",
  紙: "paper",

  // ----- 12 opposites -----
  大: ["dà", "big"],
  小: "small",
  多: ["duō", "many; much"],
  少: ["shǎo", "few; little"],
  早: "early",
  晚: "late",
  遠: ["yuǎn", "far"],
  近: "near; close",
  新: "new",
  舊: "old (not new)",
  長: ["cháng", "long"],
  短: "short (not long)",
  手機: "cell phone",

  // ----- 13 family -----
  爸爸: "dad",
  媽媽: "mom",
  哥哥: "older brother",
  姊姊: "older sister",
  弟弟: "younger brother",
  妹妹: "younger sister",
  爺爺: "grandpa (father's father)",
  奶奶: "grandma (father's mother)",
  阿公: "grandpa (Taiwanese)",
  阿嬤: "grandma (Taiwanese)",
  她: "she; her",

  // ----- 14 days and times -----
  禮拜二: ["lǐ bài èr", "Tuesday"],
  禮拜三: ["lǐ bài sān", "Wednesday"],
  禮拜四: ["lǐ bài sì", "Thursday"],
  禮拜五: ["lǐ bài wǔ", "Friday"],
  禮拜六: ["lǐ bài liù", "Saturday"],
  禮拜天: ["lǐ bài tiān", "Sunday"],
  星期天: "Sunday",
  後天: "the day after tomorrow",
  早上: "morning",
  中午: "noon",

  // ----- 15 colors -----
  紅色: "red",
  藍色: "blue",
  綠色: "green",
  黃色: "yellow",
  白色: "white",
  黑色: "black",
  粉紅色: ["fěn hóng sè", "pink"],
  咖啡色: ["kā fēi sè", "brown"],

  // ----- characters inside the words above (shown on a new word's card) -----
  姊: ["jiě", "older sister"],
  禮: "ceremony; rite",
  拜: "to worship",
  紅: ["hóng", "red"],
  藍: "blue",
  綠: ["lǜ", "green"],
  黃: "yellow",
  白: "white",
  黑: "black",
  粉: "powder",
  色: ["sè", "color"],
} satisfies Record<string, GlossaryEntry>;
