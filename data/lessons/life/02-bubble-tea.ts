import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "珍珠奶茶 — sugar and ice",
    canDo: "Order a bubble tea your way at a drink stand: size, sugar level, ice or hot.",
    unit: 1,
  },
  (l) => {
    l.word("珍珠奶茶", "Bubble tea was born in Taiwan in the 1980s. Most people just say 珍奶.");
    l.word("還是", "A 還是 B？ — A or B? It asks the other person to choose.");
    l.dialogue(
      "Size first",
      [
        ["Clerk", "請問 要 喝 什麼 ？", "What would you like to drink?"],
        ["You", "一 杯 珍珠奶茶 。", "A bubble tea."],
        ["Clerk", "大杯 還是 中杯 ？", "Large or medium?"],
        ["You", "大杯 。", "Large."],
      ],
      "Drink stands usually sell two sizes, 中杯 medium and 大杯 large. One word answers the question.",
    );
    l.hear("大杯 還是 中杯 ？", "Large or medium?", ["Hot or cold?", "For here or to go?", "How many cups?"], "What is the clerk asking?");
    l.cloze("大杯 [還是] 中杯 ？", "Large or medium?", ["也", "很", "的"]);

    l.word("甜度", "Sugar level. Every drink stand asks it.");
    l.word("冰塊", "Ice cubes — the second thing every stand asks about.", { 塊: "lump; chunk" });
    l.word("半糖", "Half sugar. The scale runs 全糖 (full), 少糖, 半糖, 微糖, 無糖 (none).");
    l.dialogue(
      "Sugar and ice",
      [
        ["Clerk", "甜度 冰塊 呢 ？", "Sugar level and ice?"],
        ["You", "半糖 少冰 。", "Half sugar, less ice."],
        ["Clerk", "好{|OK} ， 大杯 珍珠奶茶 ， 半糖 少冰 。", "OK, a large bubble tea, half sugar, less ice."],
      ],
      "甜度冰塊呢？ runs two questions together: how sweet, and how much ice? Answer sugar first, then ice.",
    );
    l.hear("甜度 冰塊 呢 ？", "Sugar level and ice?", ["Large or medium?", "Hot or cold?", "Anything else?"], "The clerk asks this. What does the clerk want to know?");

    l.word("微糖", "Light sugar: less than half.");
    l.word("無糖", "No sugar at all.");
    l.word("去冰", "No ice cubes — the drink is still cold. For just a little ice, say 少冰.", { 去: "to remove" });
    l.match(["珍珠奶茶", "甜度", "冰塊", "半糖", "微糖", "無糖"]);
    l.pick("You want your tea not sweet at all. Which do you ask for?", "無糖", ["半糖", "微糖"]);
    l.cloze("甜度 [冰塊] 呢 ？", "Sugar level and ice?", ["還是", "無糖", "大杯"]);
    l.pick(
      "The clerk asks this. It's a cold day: you want it half sugar and hot. What do you say?",
      zh("半糖 ， 熱 的{|the … one} 。"),
      [zh("半糖 去冰 。"), zh("無糖 ， 熱 的{|the … one} 。")],
      {
        say: "甜度 冰塊 呢 ？",
        tests: ["半糖", "熱"],
        explain: "熱的 — a hot one. 去冰 drinks are still cold.",
      },
    );
    l.toEn("微糖 去冰 。", "Light sugar, no ice.", ["half", "less", "hot"]);
    l.listen("一 杯 珍珠奶茶 ， 半糖 少冰 。", "One bubble tea, half sugar, less ice.", ["微糖", "去冰", "大杯"]);
    l.toZh("大杯 珍珠奶茶 ， 微糖 去冰 。", "A large bubble tea, light sugar, no ice.", ["中杯", "半糖", "少冰"], {
      accept: ["大杯 珍珠奶茶 ， 去冰 微糖 。", "珍珠奶茶 大杯 ， 微糖 去冰 。", "珍珠奶茶 大杯 ， 去冰 微糖 。"],
    });
  },
);
