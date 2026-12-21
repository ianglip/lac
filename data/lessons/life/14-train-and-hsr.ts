import { lesson } from "../lib/author";

export default lesson(
  {
    title: "高鐵還是台鐵？ — train tickets",
    canDo: "Buy a train ticket: where to, one-way or return, which train, reserved seat or not.",
    unit: 2,
    assumes: ["台中", "花蓮"],
  },
  (l) => {
    l.word("台鐵", "Taiwan Railway: the ordinary trains, all the way round the island.");
    l.word("高鐵", "The high-speed rail, down the west coast: Taipei to Taichung in about an hour.");
    l.dialogue(
      "Weekend plans",
      [
        ["Friend", "我們 搭 高鐵 去 台中 吧 ！", "Let's take the high-speed rail to Taichung!"],
        ["You", "高鐵 很 貴 ， 搭 台鐵 吧 。", "The high-speed rail is pricey. Let's take the regular train."],
        ["Friend", "台鐵 很 慢 ！", "The regular train is slow!"],
      ],
      "Both are right: the high-speed rail costs more and is much faster.",
    );
    l.which("高鐵", ["台鐵", "捷運"]);
    l.hear("高鐵 很 貴 ， 搭 台鐵 吧 。", "The high-speed rail is pricey. Let's take the regular train.", [
      "The regular train is pricey. Let's take the high-speed rail.",
      "The high-speed rail is fast. Let's take it.",
      "The high-speed rail is cheap. Let's take it.",
    ]);

    l.word("票", "A ticket. Count tickets with 張: 一張票, one ticket.");
    l.word("單程", "One-way: a single journey.", { 單: "single", 程: "journey" });
    l.word("來回", "There and back: a return ticket is a 來回票.");
    l.dialogue(
      "At the 台鐵 window",
      [
        ["You", "一 張 到 花蓮 的 票 。", "One ticket to Hualien."],
        ["Clerk", "單程 還是 來回 ？", "One-way or return?"],
        ["You", "單程 。", "One-way."],
        ["Clerk", "幾 點 的 車 ？", "Which train? What time?"],
      ],
      "The high-speed rail doesn't go down the east coast, so Hualien means 台鐵. 還是 asks this or that?",
    );
    l.hear("單程 還是 來回 ？", "One-way or return?", ["Reserved or non-reserved?", "What time is the train?", "How many tickets?"]);
    l.cloze("一 張 到 花蓮 的 [票] 。", "One ticket to Hualien.", ["站", "班", "出口"]);
    l.means("來回", ["one-way", "next stop", "to change trains"]);

    l.word("對號座", "A reserved seat: a numbered seat on one particular train.", { 對: "to match", 座: "seat" });
    l.word(
      "自由座",
      "Non-reserved, on the high-speed rail: any train that day, any free seat in the non-reserved cars. A little cheaper; on busy days you may stand.",
    );
    l.dialogue("At the 高鐵 window", [
      ["You", "兩 張 到 台中 。", "Two to Taichung."],
      ["Clerk", "對號座 還是 自由座 ？", "Reserved or non-reserved?"],
      ["You", "對號座 ， 十 點 的 車 。", "Reserved, on the ten o'clock train."],
    ]);
    l.pick("You want to catch any train today, and you don't mind where you sit. Which ticket?", "自由座", ["對號座", "來回"]);
    l.match(["台鐵", "高鐵", "票", "單程", "來回", "對號座"]);
    l.toZh("一 張 到 台中 的 票 。", "One ticket to Taichung.", ["兩", "班", "站"], { accept: ["到 台中 的 票 一 張 。"] });
    l.toZh("兩 張 來回 票 。", "Two return tickets.", ["一", "單程", "站"]);
    l.listen("兩 張 到 台中 ， 自由座 。", "Two to Taichung, non-reserved.", ["對號座", "一", "票"]);
  },
);
