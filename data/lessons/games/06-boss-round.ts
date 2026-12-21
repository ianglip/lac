import { bare, lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "捷運、便當、冷氣 — boss round",
    canDo: "Swap every mainland word from this unit for Taiwan's, fast — then use them in sentences.",
    unit: 1,
  },
  (l) => {
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "捷運", ["公車", "機車", "計程車"], { stem: simp("地铁"), grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "影片", ["簡訊", "螢幕", "軟體"], { stem: simp("视频"), grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "番茄", ["鳳梨", "高麗菜", "馬鈴薯"], { stem: simp("西红柿"), grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "冷氣", ["寶特瓶", "原子筆", "洗髮精"], { stem: simp("空调"), grid: true });
    l.match(["捷運", "便當", "影片", "冷氣", "夜市", "腳踏車"]);

    l.pick("Flip it! This is Taiwan's word. Which word would the mainland use?", simp("鼠标"), [simp("屏幕"), simp("软件")], {
      stem: "滑鼠",
      tests: ["滑鼠"],
    });
    l.pick("Odd one out: which one is not food?", "滑鼠", ["鳳梨", "便當", "泡麵"], { grid: true });
    l.pick("Listen! Which word did you hear?", bare("印表機"), [bare("螢幕"), bare("滑鼠"), bare("網路")], { say: "印表機", grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "塑膠袋", ["寶特瓶", "洗衣精", "便當"], { stem: simp("塑料袋"), grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "簡訊", ["影片", "網路", "悠遊卡"], { stem: simp("短信"), grid: true });
    l.pick("Speed round! Mainland word on top — tap the Taiwan word.", "腳踏車", ["機車", "計程車", "捷運"], { stem: simp("自行车"), grid: true });
    l.match(["鳳梨", "優格", "高麗菜", "泡麵", "簡訊", "滑鼠"]);

    l.pick("Careful: in Taiwan this word often means peanut. Which word means potato?", "馬鈴薯", ["高麗菜", "番茄", "優格"], {
      stem: simp("土豆"),
      grid: true,
    });
    l.which("便利商店", ["早餐店", "夜市", "手搖飲"]);
    l.pick("Listen! Which word did you hear?", bare("沐浴乳"), [bare("洗髮精"), bare("洗衣精"), bare("寶特瓶")], { say: "沐浴乳", grid: true });
    l.hear("這裡 有 冷氣 嗎 ？", "Is there air-con here?", ["Is there internet here?", "Can we turn on the air-con?", "Do you have a pen?"]);
    l.cloze("我 在 便利商店 買 [泡麵] 。", "I buy instant noodles at the convenience store.", ["冷氣", "捷運", "簡訊"]);
    l.listen("可以 用 悠遊卡 嗎 ？", "Can I pay with an EasyCard?", ["有", "簡訊"]);
    l.buildWord("便利商店", "convenience store — the word Taiwan says", ["夜", "市"]);
    l.toZh("我們 搭 捷運 去 夜市 吧 。", "Let's take the MRT to the night market.", ["騎", "公車", "早餐店"]);
  },
);
