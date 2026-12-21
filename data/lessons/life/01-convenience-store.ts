import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "便利商店 — at the counter",
    canDo: "Answer the three checkout questions — bag, heating, receipt — and pay by EasyCard.",
  },
  (l) => {
    l.word("需要");
    l.word("袋子");
    l.word("不用", "不用，謝謝 is the polite no to anything you are offered.");
    l.dialogue(
      "The bag question",
      [
        ["Clerk", "需要 袋子 嗎 ？", "Do you need a bag?"],
        ["You", "不用 ， 謝謝 。", "No need, thanks."],
        ["Or", "要 ， 謝謝 。", "Yes, please."],
      ],
      "Bags cost a dollar or two in Taiwan, so the clerk asks every time. Two answers cover it.",
    );
    l.hear("需要 袋子 嗎 ？", "Do you need a bag?", ["Do you have a bag?", "Is this your bag?", "Do you want it heated?"]);
    l.toZh("我 要 一 個 袋子 。", "I'd like a bag.", ["不用", "有", "這個"]);

    l.word("加熱", "Lunch boxes and buns: the clerk will microwave them for you.");
    l.hear("這個 要 加熱 嗎 ？", "Do you want this heated up?", ["Do you need a bag for this?", "Is this one hot?", "Do you want one more?"], "What is the clerk asking?");
    l.cloze("這個 要 [加熱] 嗎 ？", "Do you want this heated up?", ["袋子", "需要", "謝謝"]);

    l.word("發票", "Every purchase comes with a 發票, and each one is a ticket in a government lottery drawn every two months.");
    l.word("載具", "The barcode in your phone that stores receipts instead of printing them. Clerks often ask just 「載具？」");
    l.dialogue("The receipt question", [
      ["Clerk", "有 載具 嗎 ？", "Do you have an e-receipt barcode?"],
      ["You", "沒有 。", "No."],
      ["Clerk", "這 是 您 的 發票 。", "Here is your receipt."],
    ]);
    l.hear("有 載具 嗎 ？", "Do you have an e-receipt barcode?", ["Do you want the receipt?", "Do you have a bag?", "Do you have an EasyCard?"]);
    l.cloze("這 是 您 的 [發票] 。", "Here is your receipt.", ["袋子", "載具", "加熱"]);

    l.word("悠遊卡", "Taiwan's tap card for the MRT, buses and trains. It pays at every convenience store too.");
    l.listen("一共 八十五{|eighty-five} 元 。", "Eighty-five dollars altogether.", ["五十八{|fifty-eight}", "八十{|eighty}", "發票"]);
    l.toZh("我 用 悠遊卡 。", "I'll pay by EasyCard.", ["要", "發票", "有"]);
    l.match(["袋子", "加熱", "發票", "載具", "悠遊卡", "不用"]);
    l.pick("The clerk asks this. You brought your own bag — what do you say?", zh("不用 ， 謝謝 。"), [zh("沒有 。"), zh("我 用 悠遊卡 。")], {
      say: "需要 袋子 嗎 ？",
      tests: ["不用"],
    });
    l.toZh("不用 袋子 ， 謝謝 。 我 用 悠遊卡 。", "No bag, thanks. I'll pay by EasyCard.", ["需要", "發票", "加熱"], {
      accept: ["袋子 不用 ， 謝謝 。 我 用 悠遊卡 。"],
    });
  },
);
