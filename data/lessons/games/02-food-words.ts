import { lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "鳳梨、便當 — food words",
    canDo: "Use Taiwan's words for pineapple, tomato, potato, yogurt, cabbage, instant noodles and lunch boxes.",
    unit: 1,
  },
  (l) => {
    l.word("鳳梨", "Pineapple — the fruit inside Taiwan's famous pineapple cakes. The mainland says 菠蘿.");
    l.word("番茄", "Tomato. The mainland also says 西紅柿; Taiwan doesn't.");
    l.word("馬鈴薯", "Potato. The mainland says 土豆 — but in Taiwan, 土豆 often means peanut!");
    l.pick("You know this word from the mainland. What does Taiwan say?", "鳳梨", ["番茄", "馬鈴薯"], { stem: simp("菠萝"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "番茄", ["鳳梨", "馬鈴薯"], { stem: simp("西红柿"), grid: true });
    l.pick("Careful: in Taiwan this word often means peanut. Which word means potato?", "馬鈴薯", ["番茄", "鳳梨"], {
      stem: simp("土豆"),
      grid: true,
    });

    l.word("優格", "Yogurt. The mainland says 酸奶.");
    l.word("泡麵", "Instant noodles — every convenience store has shelves of them. The mainland says 方便麵.");
    l.word("高麗菜", "Cabbage, stir-fried with garlic on menus all over Taiwan.");
    l.pick("You know this word from the mainland. What does Taiwan say?", "優格", ["泡麵", "高麗菜"], { stem: simp("酸奶"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "泡麵", ["優格", "高麗菜", "番茄"], { stem: simp("方便面"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "高麗菜", ["馬鈴薯", "優格", "鳳梨"], { stem: simp("卷心菜"), grid: true });
    l.match(["鳳梨", "番茄", "馬鈴薯", "優格", "泡麵", "高麗菜"]);
    l.pick("Only one of these is a fruit. Which?", "鳳梨", ["高麗菜", "馬鈴薯", "泡麵"], { grid: true });

    l.word("便當", "A lunch box: rice, a main dish and a few sides. Shops, stations and convenience stores all sell them. The mainland says 盒飯.");
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "便當", ["泡麵", "優格", "高麗菜"], { stem: simp("盒饭"), grid: true });
    l.cloze("我 要 一 個 [便當] 。", "I'd like a lunch box.", ["優格", "番茄", "高麗菜"]);
    l.means("優格", ["instant noodles", "cabbage", "tomato"]);
    l.listen("我 喜歡 吃 鳳梨 。", "I like eating pineapple.", ["番茄", "要"]);
    l.buildWord("高麗菜", "cabbage — the word Taiwan says", ["心", "白"]);
    l.toZh("我 喜歡 吃 泡麵 。", "I like eating instant noodles.", ["便當", "要", "買"]);
  },
);
