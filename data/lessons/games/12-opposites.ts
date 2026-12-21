import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "大小、冷熱 — opposites",
    canDo: "Snap together seven pairs of opposites: big–small, hot–cold, far–near, new–old and more.",
    unit: 2,
  },
  (l) => {
    l.match(["大", "小", "多", "少", "冷", "熱"]);
    l.pick("What's the opposite?", "小", ["多", "熱", "少"], { stem: "大", grid: true });
    l.pick("What's the opposite?", "少", ["小", "冷", "大"], { stem: "多", grid: true });
    l.pick("Taipei in July: 34°C. Which word fits?", "熱", ["冷", "少", "小"], { grid: true });

    l.word("遠", "Far. 我家很遠 — I live a long way off.");
    l.word("近", "Near, close by: 很近.");
    l.hear("我 家 很 近 。", "My home is close by.", ["My home is far.", "My home is new.", "My home is big."]);

    l.word("舊", "Old as in not new: a 舊 phone, 舊 shoes. An old person is 老, not 舊.");
    l.pick("What's the opposite?", "舊", ["早", "短", "近"], { stem: "新", grid: true });
    l.word("長", "Long: a road, a skirt, a queue.");
    l.word("短", "Short in length. Short in height is a different word: 矮.");
    l.match(["早", "晚", "遠", "近", "長", "短"]);
    l.pick("What's the opposite?", "晚", ["舊", "遠", "小"], { stem: "早", grid: true });
    l.pick("Odd one out: which pair is not a pair of opposites?", zh("新 — 長"), [zh("大 — 小"), zh("早 — 晚"), zh("遠 — 近")], {
      tests: ["新", "長"],
      explain: "新 new goes with 舊 old; 長 long goes with 短 short.",
    });
    l.pick("You've worn this night-market T-shirt for ten years. It's…", "舊", ["新", "早", "近"], { grid: true });

    l.hear("太 晚 了 ！", "It's too late!", ["It's too early!", "It's too far!", "It's too cold!"]);
    l.means("近", ["far", "new", "short (not long)"]);
    l.which("短", ["長", "小", "少"]);
    l.cloze("我 的 手機 很 [舊] 。", "My phone is old.", ["新", "長", "遠"]);
    l.toEn("我 家 很 遠 。", "My home is far.", ["near", "big", "new"]);
    l.listen("今天 人 很 少 。", "There are few people today.", ["多", "小", "晚"]);
    l.toZh("我 的 手機 太 舊 了 。", "My phone is too old.", ["新", "長", "遠"]);
  },
);
