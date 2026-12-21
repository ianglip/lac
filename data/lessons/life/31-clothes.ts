import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "試穿 — trying it on",
    canDo: "Ask to try something on, ask for a bigger or smaller one or another color, and buy it.",
    unit: 4,
  },
  (l) => {
    l.word("試穿", "試 try + 穿 wear. In a small shop, ask before you take something to try on.");
    l.word("試衣間", "The fitting room: 試 try, 衣 clothes, 間 room.");
    l.dialogue(
      "In a clothes shop",
      [
        ["You", "請問 ， 可以 試穿 嗎 ？", "Excuse me, can I try it on?"],
        ["Clerk", "可以 ， 試衣間 在 裡面 。", "Sure, the fitting room is in the back."],
      ],
      "To say yes, repeat the verb of the question: 可以嗎？ → 可以.",
    );
    l.hear("可以 試穿 嗎 ？", "Can I try it on?", ["Can I pay by card?", "Is this on sale?", "Do you have a bigger one?"]);
    l.means("試衣間", ["cash register", "shop window", "clothes rack"]);

    l.word("件", "The measure word for tops, dresses and jackets: 這件 this one, 一件 one. Trousers take 條 instead.");
    l.word("顏色", undefined, { 色: "color" });
    l.word("別的", "Other, another: 別的顏色 other colors.", { 的: "(the … one)" });
    l.pattern({
      key: "tbcl-032",
      title: "… 的 — the … one",
      explain: "Put 的 after a description and leave the thing out: 黑的 “the black one”, 大一點的 “a bigger one”. In a shop everyone knows what “one” means.",
      examples: [
        ["有 大 一點 的{|the … one} 嗎 ？", "Do you have a bigger one?"],
        ["我 要 黑 的{|the … one} 。", "I'll take the black one."],
      ],
    });
    l.dialogue("It doesn't fit", [
      ["You", "太 小 了 。 有 大 一點 的{|the … one} 嗎 ？", "It's too small. Do you have a bigger one?"],
      ["Clerk", "有 ， 這 件 。", "Yes — this one."],
      ["You", "有 別的 顏色 嗎 ？", "Do you have other colors?"],
      ["Clerk", "有 黑 的{|the … one} 跟 白 的{|the … one} 。", "We have black and white."],
    ]);
    l.hear("有 大 一點 的{|the … one} 嗎 ？", "Do you have a bigger one?", ["Is it a bit big?", "Do you have a smaller one?", "Is this the biggest one?"]);
    l.pick("You've decided on the black one. What do you tell the clerk?", zh("我 要 黑 的{|the … one} 。"), [zh("我 要 白 的{|the … one} 。"), zh("太 小 了 。")], {
      tests: ["黑"],
    });
    l.cloze("有 [別的] 顏色 嗎 ？", "Do you have other colors?", ["大", "件", "一點"]);
    l.cloze("太 小 了 。 有 [大] 一點 的{|the … one} 嗎 ？", "It's too small. Do you have a bigger one?", ["小", "貴", "別的"]);
    l.match(["試穿", "試衣間", "件", "別的", "顏色", "黑"]);
    l.toEn("我 要 這 件 。", "I'll take this one.", ["that", "two", "try"]);
    l.listen("請問 ， 可以 試穿 嗎 ？", "Excuse me, can I try it on?", ["試衣間", "件", "有"]);
    l.toZh("有 別的 顏色 嗎 ？", "Do you have other colors?", ["大", "件", "這"]);
    l.toZh("太 大 了 。 有 小 一點 的{|the … one} 嗎 ？", "It's too big. Do you have a smaller one?", ["別的", "很", "件"]);
  },
);
