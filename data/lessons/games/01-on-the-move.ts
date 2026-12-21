import { lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "捷運、公車 — on the move",
    canDo: "Say MRT, bus, taxi, bike and scooter the Taiwan way — and take or ride them.",
    unit: 1,
  },
  (l) => {
    l.word("捷運", "Taiwan's word for the metro, in Taipei, Kaohsiung and other cities. The mainland says 地鐵.");
    l.word("公車", "The city bus. The mainland says 公交車.");
    l.word("計程車", "A taxi. Taiwan's taxis are yellow. The mainland says 出租車.");
    l.pick("You know this word from the mainland. What does Taiwan say?", "捷運", ["公車", "計程車"], { stem: simp("地铁"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "計程車", ["捷運", "公車"], { stem: simp("出租车"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "公車", ["計程車", "捷運"], { stem: simp("公交车"), grid: true });

    l.word(
      "腳踏車",
      "A bike — literally a foot-pedal vehicle. Taipei's shared bikes are YouBike. The mainland says 自行車; Taiwan uses that word mostly in writing, as on bike-path signs.",
    );
    l.word("機車", "A scooter. Taiwan's streets are full of them. The mainland says 摩托車.");
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "腳踏車", ["機車", "計程車", "公車"], { stem: simp("自行车"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "機車", ["腳踏車", "捷運", "公車"], { stem: simp("摩托车"), grid: true });
    l.match(["捷運", "公車", "計程車", "腳踏車", "機車"]);
    l.pick("Odd one out: which one has no engine?", "腳踏車", ["機車", "公車", "計程車"], { grid: true });
    l.hear("機車", "scooter", ["bicycle", "taxi", "MRT"]);

    l.word("搭", "To take the MRT, a bus or a taxi: 搭捷運, 搭公車. 坐 works too.");
    l.word("騎", "To ride something you sit astride: a bike or a scooter.");
    l.cloze("我們 [搭] 捷運 吧 。", "Let's take the MRT.", ["騎", "吃", "買"]);
    l.cloze("我 [騎] 腳踏車 。", "I ride a bike.", ["搭", "吃", "去"]);
    l.hear("我們 搭 計程車 吧 。", "Let's take a taxi.", ["Let's take the bus.", "Let's ride bikes.", "Let's take the MRT."]);
    l.listen("我 騎 機車 。", "I ride a scooter.", ["搭", "腳踏車"]);
    l.buildWord("腳踏車", "bicycle — the word Taiwan says", ["自", "行"]);
    l.toZh("我們 搭 公車 吧 。", "Let's take the bus.", ["騎", "捷運", "嗎"]);
  },
);
