import { label, lesson, zh } from "../lib/author";

// 家 here is the measure word for shops (這家店, this shop).
const JIA = "家{|(measure word for shops)}";

export default lesson(
  {
    title: "營業時間 — open or closed?",
    canDo: "Ask the time and when a shop opens or closes, and catch its regular day off.",
    unit: 5,
  },
  (l) => {
    l.word("現在");
    l.word("幾點", "What time? The answer is a number + 點: 九點, 十點. Add 半 for half past: 九點半.");
    l.word("開門", "To open for the day; literally “open the door”.");
    l.dialogue("What time does it open?", [
      ["You", "現在 幾點 ？", "What time is it?"],
      ["Friend", "九 點 半 。", "Half past nine."],
      ["You", `這 ${JIA} 店 幾點 開門 ？`, "What time does this shop open?"],
      ["Friend", "十 點 。", "At ten."],
    ]);
    l.hear(`這 ${JIA} 店 幾點 開門 ？`, "What time does this shop open?", ["What time does this shop close?", "What time is it now?", "Is this shop open now?"]);

    l.word("關門", "To close for the day.");
    l.pick("The shop owner tells you this. What does it mean?", label("They open at ten."), [label("They close at ten."), label("It's ten o'clock now.")], {
      say: "我們 十 點 開門 。",
      tests: ["開門"],
    });
    l.means("關門", ["to open (for business)", "what time", "now"]);

    l.word("營業時間", "Opening hours: on every shop door, and on the shop's map listing.", { 時: "time", 間: "between" });
    l.pick("The sign on a noodle shop door says this. When does it close?", label("9 p.m."), [label("11 a.m."), label("9 a.m.")], {
      stem: zh("營業時間 ： 11:00–21:00"),
      tests: ["營業時間"],
    });

    l.word("還", "Still. 還有開嗎？ Are you still open?");
    l.dialogue(
      "Just before closing",
      [
        ["You", "請問 ， 還 有 開 嗎 ？", "Excuse me, are you still open?"],
        ["Clerk", "有 ， 我們 十 點 關門 。", "Yes, we close at ten."],
      ],
      "有 + verb is everyday Taiwan Mandarin: 有開, “is open”. The answer is just 有 or 沒有.",
    );

    l.word("公休", "A shop's regular day off. Many small restaurants close on one weekday every week.");
    l.word("禮拜一", "Monday. In everyday speech a week is a 禮拜: 禮拜一 is Monday, 禮拜天 is Sunday.");
    l.dialogue("Closed on Mondays", [
      ["You", "你們 禮拜一 有 開 嗎 ？", "Are you open on Mondays?"],
      ["Owner", "沒有 ， 我們 禮拜一 公休 。", "No, Monday is our day off."],
    ]);
    l.match(["現在", "幾點", "開門", "關門", "營業時間", "公休"]);
    l.cloze("我們 禮拜一 [公休] 。", "We're closed on Mondays.", ["開門", "幾點", "現在"]);
    l.cloze("請問 ， [還] 有 開 嗎 ？", "Excuse me, are you still open?", ["幾點", "關門", "公休"]);
    l.toEn("現在 幾點 ？", "What time is it now?", ["open", "close", "Monday"]);
    l.listen("我們 晚上 十 點 關門 。", "We close at ten in the evening.", ["開門", "九"]);
    l.toZh(`這 ${JIA} 店 幾點 開門 ？`, "What time does this shop open?", ["關門", "現在"]);
    l.toZh("請問 ， 你們 禮拜一 有 開 嗎 ？", "Excuse me, are you open on Mondays?", ["公休", "幾點", "關門"]);
  },
);
