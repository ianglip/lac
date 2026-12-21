import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "幾位？ — a table and a menu",
    canDo: "Get a table, ask for a recommendation, order not too spicy and ask for more rice.",
    unit: 1,
  },
  (l) => {
    l.word("位", "The polite measure word for people. Staff ask 幾位？ — how many of you? — and you answer 兩位, 三位…");
    l.word("菜單");
    l.dialogue(
      "At the door",
      [
        ["Server", "幾 位 ？", "How many of you?"],
        ["You", "兩 位 。", "Two."],
        ["Server", "好{|OK} ， 這 是 菜單 。", "OK, here's the menu."],
      ],
      "The first thing you hear at a restaurant door. Answer with the number and 位.",
    );
    l.hear("幾 位 ？", "How many of you?", ["What would you like?", "For here or to go?", "How much is it?"], "The server meets you at the door. What is the question?");
    l.pick("The server asks this. There are three of you. What do you say?", zh("三{|three} 位 。"), [zh("兩 位 。"), zh("三{|three} 杯 。")], {
      say: "幾 位 ？",
      tests: ["位"],
    });

    l.word("不好意思", "Excuse me, or sorry — the polite way to call a server over in Taiwan.");
    l.word("點餐", "To order food: 點 is to pick out, 餐 is a meal.", { 點: "to pick; to order" });
    l.word("推薦", "To recommend. Ask for one and you get the house favourite.");
    l.dialogue("Ordering", [
      ["You", "不好意思 ， 我們 要 點餐 。", "Excuse me, we'd like to order."],
      ["Server", "好{|OK} 。", "Sure."],
      ["You", "有 什麼 推薦 嗎 ？", "Is there anything you recommend?"],
      ["Server", "我 推薦 這個 。", "I recommend this one."],
    ]);
    l.hear("有 什麼 推薦 嗎 ？", "Is there anything you recommend?", ["What is on the menu?", "Can we order now?", "Is this one spicy?"]);
    l.match(["位", "菜單", "不好意思", "點餐", "推薦"]);

    l.word("辣", "Spicy. 不要太辣 — not too spicy — is worth having ready.");
    l.word("碗", "A bowl, and the measure word for a bowl of something: 一碗.");
    l.word("白飯", "Plain white rice.");
    l.dialogue("During the meal", [
      ["You", "這個 不 要 太 辣 。", "This one not too spicy, please."],
      ["Server", "好{|OK} 。", "OK."],
      ["You", "不好意思 ， 再 來{|(bring) another} 一 碗 白飯 。", "Excuse me, one more bowl of rice."],
    ]);
    l.cloze("不 要 太 [辣] 。", "Not too spicy, please.", ["碗", "位", "菜單"]);
    l.toEn("我們 要 點餐 。", "We would like to order.", ["menu", "I", "rice"]);
    l.listen("我 推薦 這個 。", "I recommend this one.", ["那個", "菜單", "位"]);
    l.toZh("這個 不 要 太 辣 。", "This one not too spicy, please.", ["菜單", "碗", "也"]);
    l.toZh("不好意思 ， 再 來{|(bring) another} 一 碗 白飯 。", "Excuse me, one more bowl of rice.", ["杯", "位", "太"], {
      accept: ["不好意思 ， 白飯 再 來{|(bring) another} 一 碗 。"],
    });
  },
);
