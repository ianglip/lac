import { lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "冷氣、洗髮精 — around the house",
    canDo: "Name things at home the Taiwan way: air-con, pens, plastic bags and bottles, shampoo and soaps.",
    unit: 1,
  },
  (l) => {
    l.word("冷氣", "Air-conditioning — literally cold air. The mainland says 空調.");
    l.word("原子筆", "A ballpoint pen — literally an atom pen. The mainland says 圓珠筆.", { 原: "original", 子: "particle (原子: atom)" });
    l.word("塑膠袋", "A plastic bag. Convenience stores and supermarkets charge a dollar or two for one, so the clerk asks if you need it. The mainland says 塑料袋.");
    l.pick("You know this word from the mainland. What does Taiwan say?", "冷氣", ["原子筆", "塑膠袋"], { stem: simp("空调"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "原子筆", ["冷氣", "塑膠袋"], { stem: simp("圆珠笔"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "塑膠袋", ["原子筆", "冷氣"], { stem: simp("塑料袋"), grid: true });
    l.hear("可以 開 冷氣 嗎 ？", "Can we turn on the air-con?", ["Do you have a pen?", "Do you need a plastic bag?", "Is it cold here?"]);

    l.word("寶特瓶", "A plastic drink bottle. 寶特 is the sound of PET, the plastic it is made of. The mainland says 塑料瓶.");
    l.word("洗髮精", "Shampoo. The mainland says 洗髮水.");
    l.word("沐浴乳", "Body wash. The mainland says 沐浴露.");
    l.word("洗衣精", "Laundry liquid. Spot the pattern: Taiwan's liquid soaps often end in 精. The mainland says 洗衣液.");
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "洗髮精", ["沐浴乳", "洗衣精", "寶特瓶"], { stem: simp("洗发水"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "沐浴乳", ["洗髮精", "洗衣精", "冷氣"], { stem: simp("沐浴露"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "洗衣精", ["洗髮精", "沐浴乳", "塑膠袋"], { stem: simp("洗衣液"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "寶特瓶", ["塑膠袋", "原子筆", "洗衣精"], { stem: simp("塑料瓶"), grid: true });
    l.match(["冷氣", "原子筆", "塑膠袋", "寶特瓶", "洗髮精", "沐浴乳"]);
    l.pick("Odd one out: which one do you not wash with?", "原子筆", ["洗髮精", "沐浴乳", "洗衣精"], { grid: true });
    l.which("洗衣精", ["洗髮精", "沐浴乳", "寶特瓶"]);
    l.listen("有 原子筆 嗎 ？", "Do you have a ballpoint pen?", ["冷氣", "要"]);
    l.buildWord("洗髮精", "shampoo — the word Taiwan says", ["水", "衣"]);
    l.toZh("可以 開 冷氣 嗎 ？", "Can we turn on the air-con?", ["有", "塑膠袋", "很"]);
  },
);
