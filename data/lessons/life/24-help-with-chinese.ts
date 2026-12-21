import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "再說一次 — help with Chinese",
    canDo: "Ask people to repeat or slow down, ask what a word means, and take a compliment like a local.",
    unit: 3,
  },
  (l) => {
    l.word("不好意思", "Excuse me, sorry: the polite way to start almost any request in Taiwan.");
    l.word("次", "A time, an occasion: 一次 once. 再說一次 — say it one more time.");
    l.word("可以", "可以…嗎？ is the polite way to ask someone to do something.");
    l.dialogue("Too fast!", [
      ["Friend", "你 週末 喜歡 做 什麼 ？", "What do you like doing at the weekend?"],
      ["You", "不好意思 ， 可以 再 說 一 次 嗎 ？", "Sorry, could you say that again?"],
      ["Friend", "你 週末 喜歡 做 什麼 ？", "What do you like doing at the weekend?"],
      ["You", "可以 說 慢 一點 嗎 ？", "Could you speak a bit slower?"],
    ]);
    l.hear("可以 說 慢 一點 嗎 ？", "Could you speak a bit slower?", ["Could you say that again?", "Can you speak Chinese?", "I speak a little Chinese."], "You say this to someone who talks fast. What are you asking?");
    l.pick("The clerk said something too fast and you missed it. What do you say?", zh("不好意思 ， 可以 再 說 一 次 嗎 ？"), [zh("我 的 中文 很 好 。"), zh("很 高興 認識 你 。")], {
      tests: ["不好意思", "可以", "次"],
    });
    l.cloze("請 再 說 一 [次] 。", "Please say it one more time.", ["年", "人", "叫"]);

    l.word("怎麼", "怎麼 asks how. 中文怎麼說？ — how do you say it in Chinese?");
    l.word("意思", "Meaning. …是什麼意思？ — what does … mean?");
    l.dialogue(
      "Words you don't know",
      [
        ["You", "「 weekend 」 中文 怎麼 說 ？", "How do you say “weekend” in Chinese?"],
        ["Friend", "週末 。", "It's 週末."],
        ["You", "「 耍廢 」 是 什麼 意思 ？", "What does 耍廢 mean?"],
        ["Friend", "在 家 什麼 都 不 做 。", "Staying home and doing nothing at all."],
      ],
      "Dropping the English word into a Chinese question is exactly what people do: 「weekend」中文怎麼說？",
    );
    l.hear("「 weekend 」 中文 怎麼 說 ？", "How do you say “weekend” in Chinese?", ["What does “weekend” mean?", "Do you speak Chinese?", "How do you write “weekend” in Chinese?"]);

    l.word("還好", "OK, not bad. Taiwanese use it to play things down.");
    l.word("啦", "A particle that softens what you say and plays it down: 還好啦, 沒有啦.");
    l.dialogue(
      "The compliment",
      [
        ["Friend", "你 的 中文 很 好 ！", "Your Chinese is really good!"],
        ["You", "沒有{|no, not really} 啦 ！ 我 的 中文 不 太 好 。", "Nah! My Chinese isn't very good."],
        ["Or", "還好 啦 。", "Eh, it's OK."],
      ],
      "Taiwanese are quick to say 你的中文很好！ even after a few words. The local reply plays it down — 沒有啦 or 還好啦. A plain 謝謝 is fine too.",
    );
    l.pick("Your coworker says this. What's the local way to answer?", zh("還好 啦 。"), [zh("我 聽不懂 。"), zh("可以 說 慢 一點 嗎 ？")], {
      say: "你 的 中文 很 好 ！",
      tests: ["還好", "啦"],
    });
    l.match(["不好意思", "次", "可以", "怎麼", "意思", "還好"]);

    l.toEn("我 的 中文 不 太 好 。", "My Chinese is not very good.", ["your", "English", "bad"]);
    l.listen("這個 中文 怎麼 說 ？", "How do you say this in Chinese?", ["意思", "那個", "什麼"]);
    l.toZh("這 是 什麼 意思 ？", "What does this mean?", ["怎麼", "那個", "說"]);
    l.listen("不好意思 ， 可以 說 慢 一點 嗎 ？", "Sorry, could you speak a bit slower?", ["次", "快", "很"]);
  },
);
