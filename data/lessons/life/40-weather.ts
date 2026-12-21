import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "天氣 — rain, heat and typhoon days",
    canDo: "Ask about the weather, say it's so hot or cold, take an umbrella, and catch a typhoon day off.",
    unit: 5,
  },
  (l) => {
    l.word("天氣", undefined, { 天: "sky", 氣: "air" });
    l.word("怎麼樣", "How is it? Ask it about anything: the weather, the food, a plan.");
    l.word("下雨");
    l.word("傘", "An umbrella. In Taiwan it comes out for the summer sun as well as the rain.");
    l.dialogue(
      "Heading out",
      [
        ["You", "今天 天氣 怎麼樣 ？", "What's the weather like today?"],
        ["Friend", "下午 會{|will} 下雨 。", "It's going to rain this afternoon."],
        ["You", "要{|need to} 帶 傘 嗎 ？", "Should I take an umbrella?"],
        ["Friend", "要{|need to} ！", "Yes!"],
      ],
      "會 before a verb says what is going to happen: 會下雨, it's going to rain. To say yes to a 要 question, repeat 要.",
    );
    l.hear("今天 天氣 怎麼樣 ？", "What's the weather like today?", ["Is it going to rain today?", "Is it hot today?", "Do you have an umbrella?"]);
    l.pick(
      "Your friend asks this on the way out. It's pouring outside. What do you say?",
      zh("要{|need to} ！ 下雨 了 。"),
      [zh("今天 天氣 很 好 。"), zh("今天 好{|so} 熱 ！")],
      { say: "要{|need to} 帶 傘 嗎 ？", tests: ["下雨", "傘"] },
    );

    l.dialogue(
      "Small talk",
      [
        ["Neighbour", "今天 好{|so} 熱 ！", "It's so hot today!"],
        ["You", "對 ， 太 熱 了 ！", "Yes, way too hot!"],
      ],
      "好 before an adjective means “so”: 好熱, 好冷. Small talk with neighbours runs on it.",
    );
    l.pick("It's 35°C and sunny. What do you say to your neighbour?", zh("今天 好{|so} 熱 ！"), [zh("今天 好{|so} 冷 ！"), zh("下雨 了 ！")], {
      tests: ["熱"],
    });

    l.word("颱風", "Typhoons reach Taiwan most years, mainly in summer and early autumn.");
    l.word("颱風假", "A typhoon day off. When a strong typhoon is coming, each city and county announces whether work and school are off, usually the evening before.");
    l.word("上班", "To go to work. 不上班: no work.", { 班: "shift; work" });
    l.dialogue(
      "The night before a typhoon",
      [
        ["Coworker", "颱風 要{|going to} 來 了 ！", "A typhoon is coming!"],
        ["You", "明天 有 颱風假 嗎 ？", "Is there a typhoon day off tomorrow?"],
        ["Coworker", "有 ！ 明天 不 上班 。", "Yes! No work tomorrow."],
        ["You", "太 好 了 ！", "Great!"],
      ],
      "要…了: something is about to happen. 颱風要來了, a typhoon is on its way.",
    );
    l.hear("明天 有 颱風假 嗎 ？", "Is there a typhoon day off tomorrow?", ["Is a typhoon coming tomorrow?", "Do you work tomorrow?", "Will it rain tomorrow?"]);
    l.match(["天氣", "下雨", "傘", "颱風", "颱風假", "上班"]);
    l.cloze("下午 會{|will} [下雨] ， 要{|need to} 帶 傘 。", "It's going to rain this afternoon. Take an umbrella.", ["颱風假", "天氣", "怎麼樣"]);
    l.toEn("颱風 要{|going to} 來 了 ！", "A typhoon is coming!", ["rain", "tomorrow", "day"]);
    l.listen("今天 好{|so} 冷 ！", "It's so cold today!", ["熱", "天氣"]);
    l.toZh("要{|need to} 帶 傘 嗎 ？", "Should I take an umbrella?", ["下雨", "天氣"]);
    l.toZh("明天 有 颱風假 嗎 ？", "Is there a typhoon day off tomorrow?", ["上班", "颱風"]);
    l.toZh("颱風 要{|going to} 來 了 ， 明天 不 上班 。", "A typhoon is coming, so no work tomorrow.", ["下雨", "有", "傘"]);
  },
);
