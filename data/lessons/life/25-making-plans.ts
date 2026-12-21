import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "要不要一起去？ — making plans",
    canDo: "Ask if a friend is free, suggest a plan, fix a time and place, and add them on LINE.",
    unit: 3,
  },
  (l) => {
    l.word("有空", "Free, with time to spare. 你有空嗎？ — are you free?");
    l.word("要不要", "“Want to or not?” — the easy, friendly way to suggest a plan: 要不要一起去？");
    l.word("一起");
    l.word("啊", "好啊！ — sure! The 啊 makes the answer sound warm and willing.");
    l.dialogue("Are you free?", [
      ["Friend", "你 這個 週末 有空 嗎 ？", "Are you free this weekend?"],
      ["You", "有 啊 ！", "Yeah!"],
      ["Friend", "要不要 一起 去 看 電影 ？", "Want to go see a movie together?"],
      ["You", "好 啊 ！", "Sure!"],
    ]);
    l.hear("你 這個 週末 有空 嗎 ？", "Are you free this weekend?", ["What do you like doing at the weekend?", "Are you busy today?", "Do you have a car?"]);
    l.pick("Your friend asks this. You'd love to go. What do you say?", zh("好 啊 ！"), [zh("還好 啦 。"), zh("我 是 工程師 。")], {
      say: "要不要 一起 去 爬山 ？",
      tests: ["要不要", "啊"],
    });
    l.cloze("要不要 [一起] 去 唱歌 ？", "Want to go singing together?", ["多久", "有空", "了"]);

    l.word("見", "To see, to meet. 明天見！ — see you tomorrow!");
    l.word("捷運", "The MRT. 捷運站 is an MRT station.");
    l.word("出口", "Exit. Friends meet at a numbered MRT exit: 三號出口, exit 3.");
    l.word("加", "To add. 加LINE — add each other on LINE, the messaging app almost everyone in Taiwan uses.");
    l.dialogue("When and where?", [
      ["You", "幾 點 見 ？ 在 哪裡 見 ？", "What time shall we meet? Where?"],
      ["Friend", "七 點 ， 捷運 站 三 號 出口 。", "Seven, MRT station exit 3."],
      ["You", "好 。 我們 加 LINE 吧 ！", "OK. Let's add each other on LINE!"],
    ]);
    l.hear("幾 點 見 ？", "What time shall we meet?", ["Where shall we meet?", "What time is it?", "See you at seven!"]);
    l.match(["有空", "一起", "見", "捷運", "出口", "加"]);

    l.cloze("我們 [加] LINE 吧 ！", "Let's add each other on LINE!", ["見", "去", "有空"]);
    l.toEn("要不要 一起 去 看 電影 ？", "Do you want to go see a movie together?", ["when", "sing", "where"]);
    l.listen("七 點 ， 三 號 出口 見 。", "See you at seven, at exit 3.", ["六", "幾", "站"]);
    l.toZh("你 這個 週末 有空 嗎 ？", "Are you free this weekend?", ["要不要", "一起", "見"]);
    l.toZh("好 啊 ！ 七 點 在 捷運 站 見 。", "Sure! See you at seven at the MRT station.", ["幾", "出口", "有空"]);
  },
);
