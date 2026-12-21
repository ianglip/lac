import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "不好意思 — sorry, thanks, excuse me",
    canDo: "Excuse yourself, brush off an apology, ask a favour, and thank someone for their hard work.",
    unit: 5,
  },
  (l) => {
    l.word("不好意思", "Excuse me, or sorry, for small things: a bump on the MRT, calling a server over, a minute late. You'll hear it all day.");
    l.word("沒關係", "That's OK; never mind. The answer to an apology.");
    l.dialogue(
      "A bump on the MRT",
      [
        ["You", "不好意思 ！", "Sorry!"],
        ["Stranger", "沒關係 。", "That's OK."],
      ],
      "對不起 is a real apology, for a real mistake. For a bump or a small bother, people say 不好意思.",
    );
    l.pick("You bump into someone on the MRT and say this. What will they most likely say?", zh("沒關係 。"), [zh("不客氣 。"), zh("等一下 。")], {
      say: "不好意思 ！",
      tests: ["沒關係"],
    });

    l.word("借過", "“Coming through”: for getting past people in a packed MRT car or a night-market crowd. Often with 不好意思 in front.");
    l.hear("不好意思 ， 借過 。", "Excuse me, coming through.", ["Sorry, I'm late.", "Excuse me, may I ask something?", "That's OK, never mind."]);
    l.pick("The MRT doors open at your stop, but people are standing in the way. What do you say?", zh("不好意思 ， 借過 。"), [zh("沒關係 。"), zh("不客氣 。")], {
      tests: ["借過"],
    });

    l.word("麻煩", "Trouble, bother. 麻煩你 + a request is the everyday polite “could you…?”: literally “I trouble you to…”.");
    l.word("不會", "“Not at all”: a very common reply to 謝謝 in Taiwan. 不客氣 works too.");
    l.dialogue("Could you…?", [
      ["You", "不好意思 ， 麻煩 你 給 我 一 杯 水 。", "Excuse me, could I have a glass of water?"],
      ["Server", "好 ， 等一下 。", "Sure, just a moment."],
      ["You", "謝謝 ！", "Thanks!"],
      ["Server", "不會 。", "Not at all."],
    ]);

    l.word("辛苦", "Hard, tiring. 辛苦了 thanks someone for their effort: a coworker heading home, the delivery driver, a friend who cooked.");
    l.dialogue("End of the day", [
      ["Coworker", "我 先 走 了 。", "I'm heading off."],
      ["You", "好 ， 辛苦 了 ！", "OK, thanks for all your work today!"],
      ["Coworker", "你 也 辛苦 了 ！", "You too!"],
    ]);
    l.match([
      ["不好意思", "excuse me; sorry"],
      ["沒關係", "it's OK; never mind"],
      ["借過", "coming through"],
      ["麻煩", "trouble; to bother"],
      ["不會", "not at all (reply to thanks)"],
      ["辛苦", "hard; tiring"],
    ]);
    l.pick("A delivery driver hands you your lunch. What fits best?", zh("謝謝 ， 辛苦 了 ！"), [zh("沒關係 ！"), zh("借過 ！")], { tests: ["辛苦"] });
    l.pick("Your friend says this to you. Which reply fits?", zh("不會 。"), [zh("借過 。"), zh("我 先 走 了 。")], { say: "謝謝 ！", tests: ["不會"] });
    l.cloze("不好意思 ， [麻煩] 你 給 我 一 杯 水 。", "Excuse me, could I have a glass of water?", ["辛苦", "沒關係", "借過"]);
    l.cloze("你 也 [辛苦] 了 ！", "You too, thanks for all your work!", ["麻煩", "不會", "借過"]);
    l.toEn("不好意思 ， 我 遲到 了 。", "Sorry I'm late.", ["thank", "you", "here"]);
    l.listen("謝謝 ， 辛苦 了 ！", "Thanks, you've worked hard!", ["麻煩", "沒關係"]);
    l.toZh("不好意思 ， 麻煩 你 給 我 一 杯 水 。", "Excuse me, could I have a glass of water?", ["辛苦", "沒關係", "借過"]);
  },
);
