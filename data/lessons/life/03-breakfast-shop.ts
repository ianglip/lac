import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "早餐店 — for here or to go?",
    canDo: "Order breakfast at a neighbourhood breakfast shop and answer: for here or to go?",
    unit: 1,
  },
  (l) => {
    l.word("早餐店", "The neighbourhood breakfast shop: open from early morning, and most are closed by early afternoon.");
    l.word("老闆", "The owner. In Taiwan you call out 老闆 to whoever runs a stall or a small shop. A woman who runs it is 老闆娘.");
    l.word("蛋餅", "A thin pancake cooked with an egg and rolled up — the classic breakfast-shop order. Cheese, ham or corn can go inside.");
    l.word("內用", "For here: you'll eat in the shop.");
    l.word("外帶", "To go: you take it away. Boxing up your leftovers is a different word, 打包.");
    l.dialogue(
      "At the counter",
      [
        ["You", "老闆 ， 我 要 一 個 蛋餅 。", "Boss, I'd like an egg crepe."],
        ["Owner", "內用 還是 外帶 ？", "For here or to go?"],
        ["You", "外帶 。", "To go."],
      ],
      "Every food counter in Taiwan asks 內用還是外帶？ One word answers it.",
    );
    l.hear("內用 還是 外帶 ？", "For here or to go?", ["Large or medium?", "Hot or iced?", "Anything to drink?"], "What does the owner want to know?");
    l.pick("The owner asks this. You'll eat at your desk at work. What do you say?", zh("外帶 。"), [zh("內用 。"), zh("蛋餅 。")], {
      say: "內用 還是 外帶 ？",
      tests: ["外帶"],
    });
    l.means("內用", ["to go (takeaway)", "breakfast shop", "egg crepe"]);

    l.word("飯糰", "Sticky rice rolled tight around fillings such as fried dough and pork floss.");
    l.word("豆漿", "Soy milk, hot or iced. It is usually sweetened — ask for 無糖 if you want it plain.");
    l.dialogue("Something to drink", [
      ["Owner", "要 喝 什麼 ？", "Anything to drink?"],
      ["You", "一 杯 熱 豆漿 。", "A hot soy milk."],
      ["Owner", "好{|OK} ， 一 個 蛋餅 ， 一 杯 熱 豆漿 ， 外帶 。", "OK: an egg crepe and a hot soy milk, to go."],
    ]);
    l.match(["早餐店", "老闆", "蛋餅", "飯糰", "豆漿", "內用"]);
    l.cloze("老闆 ， 我 要 一 個 [飯糰] 。", "Boss, I'd like a rice roll.", ["豆漿", "內用", "老闆"]);
    l.cloze("一 杯 熱 [豆漿] 。", "A hot soy milk.", ["蛋餅", "飯糰", "外帶"]);
    l.toEn("一 個 蛋餅 ， 外帶 。", "An egg crepe, to go.", ["for", "here", "rice"]);
    l.listen("我 要 一 個 飯糰 ， 內用 。", "I'd like a rice roll, for here.", ["外帶", "蛋餅", "杯"]);
    l.toZh("老闆 ， 一 個 蛋餅 ， 一 杯 豆漿 ， 外帶 。", "Boss, an egg crepe and a soy milk, to go.", ["內用", "飯糰", "還是"]);
  },
);
