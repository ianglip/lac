// The vetted glossary: the reading and short English gloss lessons show for a
// word. Every Chinese word a lesson uses must be here (or carry an inline
// gloss), because the seed lexicon leads with the first dictionary sense and
// reading, which for common words is often the wrong one (比 "Belgium", 聽
// tìng, 會 huǐ).
//
//   word: "gloss"                     reading from the seed lexicon
//   word: ["pīn yīn", "gloss"]        reading given here — required for
//                                     single characters with several readings,
//                                     seed readings that are capitalised, and
//                                     words the lexicon lacks (those become new
//                                     word items, ids from 40001)
//
// Readings are Taiwan's (教育部國語辭典), written the way Taiwan textbooks
// print them: 一 and 不 carry their changed tone inside a word (一點 yì diǎn,
// 不用 bú yòng). As separate tokens 一 and 不 change tone automatically.
// Glosses are the sense the lessons use, a few words, lower case.
//
// Words a unit of lessons adds live in data/lessons/glossary/<unit>.ts (one
// file per unit, so units can be written side by side) and are merged below.
// A word may appear in several files only with the same entry.
import gamesTaiwanWords from "../glossary/games-taiwan-words";
import gamesThemes from "../glossary/games-themes";
import lifeEveryday from "../glossary/life-everyday";
import lifeFood from "../glossary/life-food";
import lifePeople from "../glossary/life-people";
import lifeShopping from "../glossary/life-shopping";
import lifeTransport from "../glossary/life-transport";

export type GlossaryEntry = string | [reading: string, gloss: string];

const CORE: Record<string, GlossaryEntry> = {
  // ----- function words -----
  我: "I; me",
  你: "you",
  您: "you (polite)",
  他: "he; him",
  的: ["de", "’s (possessive)"],
  是: "to be",
  不: ["bù", "not"],
  也: "also",
  很: "very",
  嗎: ["ma", "(yes/no question)"],
  這: ["zhè", "this"],
  這個: "this one",
  那個: ["nà ge", "that one"],
  個: ["ge", "(measure word)"],
  一: "one",
  有: "to have",
  沒有: "not have; there is no",
  要: ["yào", "to want"],
  會: ["huì", "can; to know how to"],
  用: "to use",
  再: "again",
  比: ["bǐ", "than; compared with"],

  // ----- speaking -----
  言: "speech; words",
  說: ["shuō", "to speak; to say"],
  話: "speech; what is said",
  請: "please; to ask",
  謝: "to thank",
  語: ["yǔ", "language"],
  誰: "who",
  問: "to ask",
  說話: "to speak; to talk",
  請問: "excuse me, may I ask…",
  謝謝: "thank you",
  對不起: "sorry",
  電話: "telephone",
  中文: ["Zhōng wén", "Chinese (language)"],
  台語: ["Tái yǔ", "Taiwanese (language)"],
  聽不懂: ["tīng bù dǒng", "can't understand (what one hears)"],
  次: "time; occasion",

  // ----- describing -----
  熱: "hot",
  冷: "cold",
  快: "fast",
  慢: "slow",
  貴: "expensive",
  便宜: "cheap",
  高: "tall; high",
  好: ["hǎo", "good"],
  一點: ["yì diǎn", "a little; a bit"],
  很多: ["hěn duō", "a lot; many"],

  // ----- time, places, getting around -----
  今天: "today",
  昨天: "yesterday",
  台北: ["Tái běi", "Taipei"],
  高雄: ["Gāo xióng", "Kaohsiung"],
  捷運: "MRT; metro",
  公車: "city bus",
  悠遊卡: "EasyCard",

  // ----- shops and food -----
  咖啡: "coffee",
  茶: "tea",
  需要: "to need",
  袋子: "bag",
  不用: ["bú yòng", "no need"],
  加熱: "to heat up",
  發票: "receipt",
  載具: ["zài jù", "e-receipt barcode"],
  一共: ["yí gòng", "altogether"],
  元: "dollar (NT$)",

  // ----- characters inside the words above (shown on a new word's card) -----
  聽: ["tīng", "to listen"],
  懂: "to understand",
  台: ["tái", "Taiwan (short form)"],
  捷: "quick",
  運: "to transport",
  雄: "mighty",
  需: "to need",
  袋: "bag",
  子: ["zi", "(noun ending)"],
  加: "to add",
  發: "to issue",
  票: "ticket; slip",
  載: ["zài", "to carry"],
  具: "tool",
  悠: "leisurely",
  遊: "to travel",
  卡: ["kǎ", "card"],
};

const UNITS: Record<string, Record<string, GlossaryEntry>> = {
  "life-food": lifeFood,
  "life-transport": lifeTransport,
  "life-people": lifePeople,
  "life-shopping": lifeShopping,
  "life-everyday": lifeEveryday,
  "games-taiwan-words": gamesTaiwanWords,
  "games-themes": gamesThemes,
};

const same = (a: GlossaryEntry, b: GlossaryEntry): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Words given two different entries (reading or gloss) by two glossary files. The build reports them. */
export const GLOSSARY_CONFLICTS: string[] = [];

export const GLOSSARY: Record<string, GlossaryEntry> = { ...CORE };
const from: Record<string, string> = Object.fromEntries(Object.keys(CORE).map((w) => [w, "lib/glossary.ts"]));
for (const [file, words] of Object.entries(UNITS)) {
  for (const [w, e] of Object.entries(words)) {
    const had = GLOSSARY[w];
    if (had === undefined) {
      GLOSSARY[w] = e;
      from[w] = `glossary/${file}.ts`;
    } else if (!same(had, e)) {
      GLOSSARY_CONFLICTS.push(`${w}: ${JSON.stringify(e)} in glossary/${file}.ts, but ${JSON.stringify(had)} in ${from[w]} — use one entry`);
    }
  }
}
