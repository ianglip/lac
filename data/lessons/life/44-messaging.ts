import { lesson, zh } from "../lib/author";

// 快…了: about to (我快到了, I'm almost there).
const KUAI = "快{|almost; soon}";

export default lesson(
  {
    title: "已讀不回 — texting on LINE",
    canDo: "Add a friend on LINE, text that you're here or running late, and joke about being left on read.",
    unit: 5,
  },
  (l) => {
    l.word("加", "加LINE: add someone on LINE, the messaging app almost everyone in Taiwan uses.");
    l.word("傳", "To send: a message, a photo, a sticker.");
    l.word("訊息", "A message. 傳訊息: to send a message.");
    l.dialogue("A new friend", [
      ["Friend", "我們 加 LINE 吧 ！", "Let's add each other on LINE!"],
      ["You", "好 ！", "Sure!"],
      ["Friend", "我 傳 訊息 給 你 。", "I'll send you a message."],
    ]);
    l.hear("我們 加 LINE 吧 ！", "Let's add each other on LINE!", ["Let's send a message!", "Do you have LINE?", "Let's call each other!"]);
    l.means("訊息", ["phone", "friend", "sticker"]);

    l.word("等一下", "Wait a moment. It also means “in a bit”: 我等一下傳給你, I'll send it in a bit.");
    l.word("遲到", "To be late (for a meeting, class or work).");
    l.dialogue("Where are you?", [
      ["Friend", "我 到 了 ， 你 在 哪裡 ？", "I'm here. Where are you?"],
      ["You", `等一下 ！ 我 ${KUAI} 到 了 。`, "Hang on! I'm almost there."],
      ["Friend", "你 又 遲到 了 ！", "You're late again!"],
    ], "我到了: I'm here (I've arrived). 快…了: almost. 我快到了: I'm almost there.");
    l.hear("我 到 了 ， 你 在 哪裡 ？", "I'm here. Where are you?", ["I'm almost there. Wait!", "Sorry, I'm late!", "Where do you live?"]);
    l.pick("Your friend texts this. You're two minutes away. What do you reply?", zh(`等一下 ！ 我 ${KUAI} 到 了 。`), [zh("我 到 了 ！"), zh("我們 加 LINE 吧 ！")], {
      say: "你 在 哪裡 ？",
      tests: ["等一下"],
    });

    l.word("已讀不回", "Read, no reply. Once you open a message, LINE shows the sender 已讀 (“read”), so ignoring it is out in the open. A favourite complaint, and a running joke.");
    l.dialogue("Left on read", [
      ["You", "我 傳 訊息 給 他 ， 他 已讀不回 ！", "I messaged him and he left me on read!"],
      ["Friend", "他 在{|(doing) right now} 工作 吧{|(guess) probably} 。", "He's probably working."],
    ]);
    l.match(["加", "傳", "訊息", "等一下", "遲到", "已讀不回"]);
    l.which("已讀不回", ["遲到", "等一下", "訊息"]);
    l.cloze("對不起 ， 我 [遲到] 了 ！", "Sorry, I'm late!", ["傳", "加", "訊息"]);
    l.toEn("我 傳 訊息 給 你 。", "I'll send you a message.", ["late", "read", "wait"]);
    l.listen(`等一下 ！ 我 ${KUAI} 到 了 。`, "Hang on! I'm almost there.", ["遲到", "又"]);
    l.toZh("我們 加 LINE 吧 ！", "Let's add each other on LINE!", ["傳", "訊息"]);
    l.toZh("我 傳 訊息 給 他 ， 他 已讀不回 ！", "I messaged him and he left me on read!", ["遲到", "等一下"], {
      accept: ["我 給 他 傳 訊息 ， 他 已讀不回 ！"],
    });
  },
);
