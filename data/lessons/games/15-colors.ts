import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "咖啡色 — colors",
    canDo: "Name eight colors, and say brown the Taiwan way: 咖啡色.",
    unit: 2,
  },
  (l) => {
    l.word("紅色", "Red, the lucky color: Lunar New Year money comes in a red envelope, a 紅包.");
    l.word("白色", "White.");
    l.word("黑色", "Black.");
    l.pick("What color is this?", "白色", ["黑色", "紅色"], { stem: "牛奶", grid: true });
    l.pick("What color is the NT$100 bill?", "紅色", ["白色", "黑色"], { grid: true });

    l.word("藍色", "Blue.");
    l.word("綠色", "Green. Taiwan's post boxes stand in pairs: green for ordinary mail, red for express.");
    l.word("黃色", "Yellow.");
    l.pick("What color are Taiwan's taxis?", "黃色", ["綠色", "藍色", "白色"], { grid: true });
    l.match(["紅色", "白色", "黑色", "藍色", "綠色", "黃色"]);

    l.word("粉紅色", "Pink: 粉 is powder, so pink is powder-red.");
    l.word("咖啡色", "Brown, Taiwan style: coffee color. You may have learned 棕色; in Taiwan people say 咖啡色.");
    l.pick("Odd one out: which one is not a color?", "咖啡", ["咖啡色", "粉紅色", "黑色"], {
      grid: true,
      tests: ["咖啡色", "咖啡"],
      explain: "咖啡 is the coffee itself. Add 色 and it becomes a color: brown.",
    });
    l.means("咖啡色", ["coffee", "black", "red"]);
    l.hear("我 要 粉紅色 的{|(the … one)} 。", "I'd like the pink one.", ["I'd like the red one.", "I'd like the white one.", "I'd like the brown one."], "In a shop, someone says this. Which one do they want?");
    l.which("綠色", ["藍色", "黃色", "紅色"]);
    l.pick("Which sentence says “My phone is black”?", zh("我 的 手機 是 黑色 的{|(the … one)} 。"), [zh("我 的 手機 是 白色 的{|(the … one)} 。"), zh("我 的 手機 是 藍色 的{|(the … one)} 。")], {
      tests: ["黑色"],
    });

    l.buildWord("咖啡色", "brown, the Taiwan way", ["紅", "黑"]);
    l.listen("這 件 衣服 是 粉紅色 的{|(the … one)} 。", "This piece of clothing is pink.", ["紅色", "白色", "很"]);
    l.toZh("我 要 咖啡色 的{|(the … one)} 。", "I'd like the brown one.", ["咖啡", "白色", "是"]);
  },
);
