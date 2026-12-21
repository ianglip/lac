import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "來台灣多久了？ — your life here",
    canDo: "Say how long you've been in Taiwan, where you live, and that you like it here.",
    unit: 3,
  },
  (l) => {
    l.word("來");
    l.word("多久");
    l.word("了", "At the end of an answer about time, 了 means “so far”: 兩年了 — it's been two years.");
    l.word("住");
    l.dialogue(
      "How long have you been here?",
      [
        ["Friend", "你 來 台灣 多久 了 ？", "How long have you been in Taiwan?"],
        ["You", "兩 年 了 。", "Two years."],
        ["Friend", "你 住 在 哪裡 ？", "Where do you live?"],
        ["You", "我 住 在 台中 。", "I live in Taichung."],
      ],
      "You will hear these two questions a lot. The short answer is just the time plus 了: 半年了, 兩年了.",
    );
    l.hear("你 來 台灣 多久 了 ？", "How long have you been in Taiwan?", ["Do you like Taiwan?", "Where do you live in Taiwan?", "Is this your first time in Taiwan?"]);
    l.pick("Your friend asks this. You moved here two years ago. What do you say?", zh("兩 年 了 。"), [zh("我 住 在 台中 。"), zh("我 是 美國 人 。")], {
      say: "你 來 台灣 多久 了 ？",
      tests: ["多久", "了", "年"],
    });
    l.cloze("我 [住] 在 台中 。", "I live in Taichung.", ["叫", "多久", "了"]);

    l.word("喜歡");
    l.word("東西", "Things, stuff. Next to 好吃 it means the food: 東西很好吃 — the food is great.");
    l.word("好吃");
    l.dialogue("Do you like it here?", [
      ["Friend", "你 喜歡 台灣 嗎 ？", "Do you like Taiwan?"],
      ["You", "很 喜歡 ！ 東西 很 好吃 。", "I love it! The food is great."],
    ]);
    l.hear("東西 很 好吃 。", "The food is great.", ["I like Taiwan.", "The food is expensive.", "I live in Taichung."], "What is your friend saying?");
    l.match(["來", "多久", "住", "喜歡", "東西", "好吃"]);

    l.toEn("你 住 在 哪裡 ？", "Where do you live?", ["are", "name", "long"]);
    l.listen("我 來 台灣 半 年 了 。", "I've been in Taiwan for half a year.", ["兩", "住", "多久"]);
    l.cloze("你 來 台灣 多久 [了] ？", "How long have you been in Taiwan?", ["嗎", "很", "是"]);
    l.toZh("我 很 喜歡 台灣 。", "I really like Taiwan.", ["住", "是", "了"]);
    l.toZh("我 住 在 台中 ， 來 台灣 兩 年 了 。", "I live in Taichung. I've been in Taiwan for two years.", ["多久", "喜歡", "半"], {
      accept: ["我 住 台中 ， 來 台灣 兩 年 了 。"],
    });
  },
);
