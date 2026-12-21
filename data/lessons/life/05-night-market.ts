import { label, lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "夜市 — cut or not, spicy or not",
    canDo: "Ask a night-market stall the price, then order a chicken cutlet cut and as spicy as you like.",
    unit: 1,
  },
  (l) => {
    l.word("夜市", "Most night markets open in the late afternoon and run until about midnight.");
    l.word("雞排", "A big fried chicken cutlet — a night-market favourite, usually 70 to 100 dollars.");
    l.word("多少錢", "How much? Point at what you want and ask: 這個多少錢？");
    l.word("塊", "Dollars, in speech. Prices are written 元 but said 塊: 八十塊 is NT$80.");
    l.word("份", "A portion, one order of a dish: 一份.");
    l.dialogue(
      "How much?",
      [
        ["You", "老闆 ， 這個 多少錢 ？", "Boss, how much is this?"],
        ["Owner", "一 份 八十{|eighty} 塊 。", "Eighty dollars each."],
        ["You", "好{|OK} ， 一 份 。", "OK, one please."],
      ],
      "一份八十塊 — one portion, eighty dollars. Point at what you want and the price is all you need.",
    );
    l.hear("這個 多少錢 ？", "How much is this?", ["What is this?", "Is this spicy?", "Do you want it cut?"]);
    l.pick("The owner says this. How much is one?", label("NT$80"), [label("NT$18"), label("NT$800")], {
      say: "一 份 八十{|eighty} 塊 。",
      tests: ["塊", "份"],
    });

    l.word("切", "To cut. Cut, the cutlet comes in bite-size pieces; uncut, you get it whole.");
    l.word("小辣", "A little spicy. Stalls shake on chili powder in steps: 小辣, 中辣, 大辣.");
    l.dialogue("Cut? Spicy?", [
      ["Owner", "要 切 嗎 ？", "Do you want it cut?"],
      ["You", "要 。", "Yes."],
      ["Owner", "要 辣 嗎 ？", "Do you want it spicy?"],
      ["You", "小辣 。", "A little spicy."],
    ]);
    l.hear("要 切 嗎 ？", "Do you want it cut?", ["Do you want it spicy?", "Do you want a bag?", "How many do you want?"], "What is the owner asking?");
    l.pick("The owner asks this. You like just a little heat. What do you say?", zh("小辣 。"), [zh("要 切 。"), zh("一 份 。")], {
      say: "要 辣 嗎 ？",
      tests: ["小辣"],
    });
    l.match(["夜市", "雞排", "多少錢", "份", "切", "小辣"]);
    l.cloze("老闆 ， 這個 [多少錢] ？", "Boss, how much is this?", ["小辣", "切", "夜市"]);
    l.cloze("一 份 八十{|eighty} [塊] 。", "Eighty dollars each.", ["份", "切", "辣"]);
    l.toEn("我 要 一 份 雞排 。", "I'd like one chicken cutlet.", ["two", "spicy", "cut"]);
    l.listen("要 切 ， 小辣 。", "Cut it, a little spicy.", ["不", "辣", "份"]);
    l.toZh("老闆 ， 一 份 雞排 ， 要 切 ， 小辣 。", "Boss, one chicken cutlet — I want it cut, a little spicy.", ["不", "多少錢", "塊"]);
  },
);
