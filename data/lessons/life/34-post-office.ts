import { label, lesson } from "../lib/author";

export default lesson(
  {
    title: "郵局 — sending things home",
    canDo: "Buy stamps, send a letter or a parcel abroad, and ask how long it will take.",
    unit: 4,
  },
  (l) => {
    l.word("郵局", "The post office. Taiwan's are green, and they double as banks: many people keep a savings account there.");
    l.word("寄", "To send by post: 寄信 send a letter, 寄包裹 send a parcel.");
    l.word("信", "A letter. Outside the post office stand two postboxes: green for ordinary mail, red for express and airmail.");
    l.word("郵票", "A stamp. Count stamps with 張, the measure word for flat things: 五張郵票.");
    l.dialogue("Buying stamps", [
      ["You", "你好 ， 我 要 買 郵票 。", "Hi, I'd like to buy some stamps."],
      ["Clerk", "要 幾 張 ？", "How many?"],
      ["You", "五 張 ， 謝謝 。", "Five, thanks."],
    ]);
    l.hear("我 要 寄 信 到{|to (a place)} 美國 。", "I'd like to send a letter to the US.", ["I'd like to buy stamps for the US.", "I got a letter from the US.", "I'd like to send a parcel to Japan."]);
    l.means("郵局", ["police station", "pharmacy", "train station"]);
    l.cloze("我 要 買 五 張 [郵票] 。", "I'd like to buy five stamps.", ["信", "郵局", "寄"]);

    l.word("包裹", "A parcel.");
    l.word("禮拜", "A week. In speech Taiwan says 禮拜 at least as often as 星期: 禮拜一 is Monday.");
    l.word("大概", "About, probably: the word for any rough guess.");
    l.dialogue(
      "Sending a parcel",
      [
        ["You", "我 要 寄 包裹 到{|to (a place)} 美國 。", "I'd like to send a parcel to the US."],
        ["You", "寄 到{|to (a place)} 美國 要 多久 ？", "How long does it take to get to the US?"],
        ["Clerk", "大概 一兩{yì liǎng|one or two} 個 禮拜 。", "About one or two weeks."],
      ],
      "寄到美國要多久？ works for anywhere: swap in 日本, 英國 or your own country.",
    );
    l.hear("寄 到{|to (a place)} 美國 要 多久 ？", "How long does it take to get to the US?", ["How much is it to send to the US?", "When are you going to the US?", "Can I send this to the US?"]);
    l.pick("You asked how long it takes. What did the clerk say?", label("About one or two weeks"), [label("About one or two days"), label("About two months"), label("Exactly one week")], {
      say: "大概 一兩{yì liǎng|one or two} 個 禮拜 。",
      tests: ["大概", "禮拜"],
    });
    l.cloze("我 要 [寄] 包裹 到{|to (a place)} 美國 。", "I'd like to send a parcel to the US.", ["買", "用", "有"]);
    l.match(["郵局", "寄", "信", "郵票", "包裹", "禮拜"]);
    l.toEn("我 要 買 五 張 郵票 。", "I'd like to buy five stamps.", ["letters", "two", "send"]);
    l.listen("寄 到{|to (a place)} 美國 要 多久 ？", "How long does it take to get to the US?", ["幾", "多少錢", "信"]);
    l.toZh("我 要 寄 信 到{|to (a place)} 美國 。", "I'd like to send a letter to the US.", ["包裹", "買", "張"]);
    l.toZh("我 要 寄 包裹 到{|to (a place)} 美國 。 大概 要 多久 ？", "I'd like to send a parcel to the US. About how long will it take?", ["信", "幾", "張"]);
  },
);
