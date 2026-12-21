import { label, lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "搭公車 — does this bus go there?",
    canDo: "Ask if a bus goes your way, tap your card, and get off at the right stop.",
    unit: 2,
    assumes: ["台北車站"],
  },
  (l) => {
    l.word("公車站", "A bus stop. When your bus comes, raise your hand, or it may drive straight past.");
    l.word("班", "Counts runs of a bus or train: 這班車 is this bus, the one pulling in now.");
    l.dialogue(
      "At the door of the bus",
      [
        ["You", "請問 ， 這 班 車 有 到 台北車站 嗎 ？", "Excuse me, does this bus go to Taipei Main Station?"],
        ["Driver", "有 。", "Yes."],
        ["Or", "沒有 。", "No."],
      ],
      "有到…嗎？ — does it go to…? — is everyday Taiwan Mandarin. The answer is just 有 or 沒有.",
    );
    l.hear("這 班 車 有 到 台北車站 嗎 ？", "Does this bus go to Taipei Main Station?", [
      "Is this the stop for Taipei Main Station?",
      "When does this bus get to Taipei Main Station?",
      "Is this bus full?",
    ]);
    l.pick(
      "You ask the driver the question above. Listen to the answer. Do you get on?",
      label("No — it doesn't go there"),
      [label("Yes — it goes there"), label("Yes, but change buses on the way")],
      { stem: zh("這 班 車 有 到 台北車站 嗎 ？"), say: "沒有 。", tests: ["班"] },
    );
    l.cloze("這 [班] 車 有 到 台北車站 嗎 ？", "Does this bus go to Taipei Main Station?", ["站", "往", "在"]);

    l.word("上車", "To get on. You know 下車, to get off.");
    l.word("刷卡", "To tap (or swipe) a card. On the bus, tap your EasyCard on the reader by the door.");
    l.which("上車", ["下車", "轉車"]);
    l.pick("You step onto the bus and the driver says this. What should you do?", label("Tap your card"), [label("Show your ticket"), label("Move to the back")], {
      say: "請 刷卡 。",
      tests: ["刷卡"],
    });

    l.word("下一站", "The next stop. Watch the screen at the front, and press the bell before your stop.");
    l.word("司機", "The driver. Lots of passengers say 謝謝 to the driver on the way out.");
    l.dialogue(
      "Your stop",
      [
        ["Announcement", "下一站 ， 台北車站 。", "Next stop: Taipei Main Station."],
        ["Friend", "我們 下一站 下車 。", "We get off at the next stop."],
        ["You", "司機 ， 謝謝 ！", "Thank you, driver!"],
      ],
    );
    l.hear("下一站 ， 台北車站 。", "Next stop: Taipei Main Station.", [
      "This stop: Taipei Main Station.",
      "Change at Taipei Main Station.",
      "Last stop: Taipei Main Station.",
    ]);
    l.match(["公車站", "班", "上車", "刷卡", "下一站", "司機"]);
    l.cloze("我們 [下一站] 下車 。", "We get off at the next stop.", ["公車站", "司機", "上車"]);
    l.toZh("我 在 公車站 等 你 。", "I'll wait for you at the bus stop.", ["上車", "站", "下車"]);
    l.toZh("我們 下一站 下車 。", "We get off at the next stop.", ["上車", "公車站", "刷卡"]);
    l.listen("請問 ， 這 班 車 有 到 台北車站 嗎 ？", "Excuse me, does this bus go to Taipei Main Station?", ["站", "下車", "上車"]);
  },
);
