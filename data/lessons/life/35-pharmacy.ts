import { label, lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "藥局 — I've caught a cold",
    canDo: "Tell a pharmacist what hurts, ask for cold medicine, and understand how often to take it.",
    unit: 4,
  },
  (l) => {
    l.word("藥局", "A pharmacy. The pharmacist asks what's wrong and sells you cold medicine over the counter; for anything worse, see a doctor at a local clinic.");
    l.word("感冒", "A cold, and catching one: 我感冒了 — I've caught a cold.");
    l.word("藥", "Medicine. In Chinese you eat it: 吃藥, take medicine.");
    l.dialogue(
      "At the counter",
      [
        ["Pharmacist", "你好 ， 怎麼 了 ？", "Hi, what's the matter?"],
        ["You", "我 感冒 了 。", "I've caught a cold."],
        ["You", "有 沒有 感冒 藥 ？", "Do you have any cold medicine?"],
        ["Pharmacist", "有 。", "Yes, we do."],
      ],
      "有沒有…？ asks the same thing as 有…嗎？ — is there any …? The answer is 有 or 沒有.",
    );
    l.hear("有 沒有 感冒 藥 ？", "Do you have any cold medicine?", ["Is this medicine for colds?", "Where is the pharmacy?", "Have you caught a cold?"]);
    l.pick("The pharmacist asks you this. What's a good answer?", zh("我 感冒 了 。"), [zh("這個 多少錢 ？"), zh("我 不 要 。")], {
      say: "你好 ， 怎麼 了 ？",
      tests: ["感冒"],
    });
    l.means("藥局", ["clinic", "hospital", "supermarket"]);
    l.cloze("有 沒有 感冒 [藥] ？", "Do you have any cold medicine?", ["錢", "藥局", "飯"]);

    l.word("頭痛", "頭 head + 痛 hurt. Any body part + 痛 says what hurts: 喉嚨痛, a sore throat.");
    l.word("喉嚨", "The throat.");
    l.word("次", "A time, as in how many times: 三次 three times, 一天三次 three times a day.");
    l.word("飯後", "After meals. You'll see it on medicine bags, next to 飯前 before meals and 睡前 at bedtime.");
    l.dialogue("How to take it", [
      ["You", "我 頭痛 ， 喉嚨 也 很 痛 。", "I have a headache, and my throat really hurts too."],
      ["Pharmacist", "這個 一 天 吃 三 次 ， 飯後 吃 。", "Take this three times a day, after meals."],
      ["Pharmacist", "要 多{|more; a lot} 喝 水 。", "And drink lots of water."],
      ["You", "好 ， 謝謝 。", "OK, thanks."],
    ]);
    l.hear("我 頭痛 ， 喉嚨 也 很 痛 。", "I have a headache, and my throat really hurts too.", ["My throat hurts, but my head doesn't.", "I have a headache and a fever.", "My throat hurts after meals."]);
    l.pick("The pharmacist says this. How often do you take the medicine?", label("Three times a day"), [label("Once a day"), label("Every three days"), label("Three pills at once")], {
      say: "這個 一 天 吃 三 次 。",
      tests: ["次"],
    });
    l.match(["藥局", "感冒", "藥", "頭痛", "喉嚨", "飯後"]);
    l.toEn("這個 一 天 吃 三 次 。", "Take this three times a day.", ["once", "after", "meals"]);
    l.cloze("一 天 吃 三 次 ， [飯後] 吃 。", "Three times a day, after meals.", ["頭痛", "藥局", "喉嚨"]);
    l.listen("飯後 吃 ， 要 多{|more; a lot} 喝 水 。", "Take it after meals, and drink lots of water.", ["次", "藥", "很"]);
    l.toZh("我 感冒 了 ， 喉嚨 很 痛 。", "I've caught a cold, and my throat really hurts.", ["頭痛", "藥", "次"]);
    l.toZh("我 感冒 了 。 有 沒有 感冒 藥 ？", "I've caught a cold. Do you have any cold medicine?", ["頭痛", "飯後", "很"]);
  },
);
