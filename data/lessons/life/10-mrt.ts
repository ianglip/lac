import { label, lesson } from "../lib/author";

export default lesson(
  {
    title: "搭捷運 — which stop, which exit",
    canDo: "Ask which stop to get off at and where to change, meet at an exit, and top up your EasyCard.",
    unit: 2,
    assumes: ["台北車站", "淡水", "士林夜市", "劍潭"],
  },
  (l) => {
    l.word("捷運", "Taiwan's metro. Once you're through the gates: no eating or drinking, not even water or gum.");
    l.word("下車", "To get off. 在…站下車: get off at … station.");
    l.word("轉車", "To change trains, or change lines.");
    l.dialogue(
      "Which stop?",
      [
        ["You", "去 士林夜市 要 在 哪 一 站 下車 ？", "Which stop do I get off at for Shilin Night Market?"],
        ["Friend", "在 劍潭 站 下車 。", "Get off at Jiantan."],
        ["You", "要 轉車 嗎 ？", "Do I have to change?"],
        ["Friend", "要 ， 在 台北車站 轉車 。", "Yes, change at Taipei Main Station."],
      ],
      "You're starting on the blue line. The market is called Shilin, but its stop is Jiantan, one stop before Shilin station.",
    );
    l.hear("去 士林夜市 要 在 哪 一 站 下車 ？", "Which stop do I get off at for Shilin Night Market?", [
      "Do I change trains for Shilin Night Market?",
      "How far is Shilin Night Market?",
      "Which exit is Shilin Night Market?",
    ]);
    l.pick("Your friend tells you this. What do you do at Taipei Main Station?", label("Change trains"), [label("Leave the station"), label("Top up your card")], {
      say: "在 台北車站 轉車 。",
      tests: ["轉車"],
    });
    l.cloze("在 劍潭 站 [下車] 。", "Get off at Jiantan.", ["轉車", "上車", "去"]);

    l.word("搭", "Taiwan's everyday verb for taking the MRT, a bus or a taxi. 坐 is heard too.");
    l.word("往", "Toward. Platform signs show 往 + the last stop of the line: that's the train's direction.");
    l.word("出口", "Exit. Station exits are numbered, and friends meet at them: 二號出口 is Exit 2.");
    l.dialogue(
      "On LINE, on the way",
      [
        ["Friend", "你 在 哪裡 ？", "Where are you?"],
        ["You", "我 在 台北車站 轉車 。", "Changing at Taipei Main Station."],
        ["Friend", "搭 往 淡水 的 車 。 我 在 二 號 出口 。", "Take the one toward Tamsui. I'm at Exit 2."],
        ["You", "好{|OK} ， 二 號 出口 見 ！", "OK, see you at Exit 2!"],
      ],
      "From Taipei Main Station the red line runs two ways, 往淡水 and 往象山. Jiantan is on the way to Tamsui.",
    );
    l.hear(
      "請問 ， 往 淡水 是 在 這裡 搭 嗎 ？",
      "Excuse me, is this where I get the train toward Tamsui?",
      ["Excuse me, is Tamsui the next stop?", "Excuse me, where do I change for Tamsui?", "Excuse me, is Tamsui far from here?"],
      "You ask a station worker this. What are you asking?",
    );
    l.pick("Your friend sends a voice message. Where are they?", label("At Exit 2"), [label("At the second stop"), label("On platform 2")], {
      say: "我 在 二 號 出口 。",
      tests: ["出口"],
    });
    l.match(["捷運", "下車", "轉車", "搭", "往", "出口"]);

    l.word("悠遊卡", "Taiwan's tap card: MRT gates, buses, convenience stores.");
    l.word("加值", "To top up a card: at the machines in any MRT station, or at a convenience store counter.");
    l.dialogue(
      "At the convenience store",
      [
        ["You", "我 要 加值 。", "I'd like to top up."],
        ["Clerk", "加值 多少 ？", "How much?"],
        ["You", "五百{|five hundred} 。", "Five hundred."],
      ],
      "Tap in at the gate and tap out at your stop: the ride, NT$20–65, comes off the card as you leave.",
    );
    l.cloze("我 的 悠遊卡 要 [加值] 。", "My EasyCard needs a top-up.", ["轉車", "下車", "出口"]);
    l.toZh("在 台北車站 轉車 。", "Change at Taipei Main Station.", ["下車", "往", "出口"]);
    l.toZh("我 要 加值 五百{|five hundred} 。", "I'd like to top up five hundred.", ["多少", "轉車", "搭"]);
    l.listen("搭 往 淡水 的 捷運 ， 在 劍潭 站 下車 。", "Take the MRT toward Tamsui and get off at Jiantan.", ["轉車", "出口", "上車"]);
  },
);
