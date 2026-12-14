import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "比 — more than",
    canDo: "Say one thing is hotter, faster or cheaper than another — by a little, by a lot, or not as much.",
    assumes: ["台北"],
  },
  (l) => {
    l.word("捷運", "The MRT — Taiwan's word for a metro. The mainland says 地鐵.");
    l.word("比", "On its own: to compare.");
    l.pattern({
      key: "tbcl-094",
      title: "A 比 B + adjective",
      explain:
        "A 比 B + adjective means “A is more … than B”. The thing that wins comes first. The adjective stands bare: no 很, and no word for “more” — 比 already says it.",
      examples: [
        ["今天 比 昨天 熱 。", "Today is hotter than yesterday."],
        ["捷運 比 公車 快 。", "The MRT is faster than the bus."],
        ["這個 比 那個 貴 。", "This one is more expensive than that one."],
      ],
    });
    l.cloze("今天 [比] 昨天 冷 。", "Today is colder than yesterday.", ["很", "是", "也"]);
    l.pick("Which one costs more?", "咖啡", ["茶"], {
      stem: zh("咖啡 比 茶 貴 。"),
      explain: "The first thing named is the one that is more: coffee is more expensive than tea.",
    });
    l.pick("Which sentence is correct?", zh("他 比 我 高 。"), [zh("他 比 我 很 高 。"), zh("他 很 比 我 高 。")], {
      explain: "他比我高 — he is taller than me. 很 has no place in a 比 sentence.",
    });
    l.toEn("這個 比 那個 貴 。", "This one is more expensive than that one.", ["cheaper", "not", "as"]);
    l.toZh("今天 比 昨天 熱 。", "Today is hotter than yesterday.", ["很", "是", "冷"]);

    l.word("高雄", "Taiwan's big southern port city — warmer than Taipei all year.");
    l.pattern({
      title: "By how much: adjective + 一點 / 很多",
      explain:
        "The amount goes after the adjective: 熱一點 “a bit hotter”, 熱很多 “a lot hotter”. 很多 after the adjective is fine; 很 in front of it is still wrong.",
      examples: [
        ["高雄 比 台北 熱 一點 。", "Kaohsiung is a bit hotter than Taipei."],
        ["捷運 比 公車 快 很多 。", "The MRT is a lot faster than the bus."],
      ],
    });
    l.cloze("這個 比 那個 便宜 [一點] 。", "This one is a bit cheaper than that one.", ["很", "比", "不"]);
    l.toZh("捷運 比 公車 快 很多 。", "The MRT is a lot faster than the bus.", ["很", "一點", "慢"]);

    l.pattern({
      key: "tbcl-123",
      title: "Not as … as: A 沒有 B + adjective",
      explain:
        "To say A falls short of B, put 沒有 where 比 was: “A is not as … as B”. Don't reach for 不: 「A 不比 B 熱」 only says A is no hotter than B — a different, rarer claim.",
      examples: [
        ["台北 沒有{|not as … as} 高雄 熱 。", "Taipei is not as hot as Kaohsiung."],
        ["公車 沒有{|not as … as} 捷運 快 。", "The bus is not as fast as the MRT."],
      ],
    });
    l.pick("“Taipei is not as hot as Kaohsiung.”", zh("台北 沒有{|not as … as} 高雄 熱 。"), [zh("台北 比 高雄 不 熱 。"), zh("高雄 沒有{|not as … as} 台北 熱 。")], {
      explain: "沒有 takes 比's place, and the one that falls short comes first.",
    });
    l.toEn("公車 沒有{|not as … as} 捷運 快 。", "The bus is not as fast as the MRT.", ["than", "more", "faster"]);
    l.listen("今天 沒有{|not as … as} 昨天 冷 。", "Today is not as cold as yesterday.", ["比", "熱", "很"]);
    l.toZh("我 的 中文 沒有{|not as … as} 你 的 好 。", "My Chinese is not as good as yours.", ["比", "不", "很"]);
    l.toZh("高雄 比 台北 熱 一點 。", "Kaohsiung is a bit hotter than Taipei.", ["很多", "沒有{|not as … as}", "冷"]);
  },
);
