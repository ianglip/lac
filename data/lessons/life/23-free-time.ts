import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "週末 — what do you do for fun?",
    canDo: "Ask what someone likes doing at the weekend and say you like hiking, movies, KTV or ball games.",
    unit: 3,
  },
  (l) => {
    l.word("週末");
    l.word("爬山", "Literally “climb mountain”: hiking. Taipei has trails a short MRT ride from the city centre.");
    l.word("耍廢", "Casual slang for a day of doing nothing on purpose. Very common in everyday talk.");
    l.dialogue("Weekend plans", [
      ["Friend", "你 週末 喜歡 做 什麼 ？", "What do you like doing at the weekend?"],
      ["You", "我 喜歡 爬山 。 你 呢 ？", "I like hiking. You?"],
      ["Friend", "我 喜歡 在 家 耍廢 。", "I like lazing around at home."],
    ]);
    l.hear("你 週末 喜歡 做 什麼 ？", "What do you like doing at the weekend?", ["What do you do for work?", "Do you like weekends?", "Where do you live?"], "Your coworker asks you this on Friday. What do they want to know?");
    l.means("爬山", ["to swim", "to go shopping", "to sleep in"]);

    l.word("電影", "看電影 is to watch a movie: 看 covers looking, watching and reading.");
    l.word("唱歌");
    l.word("打球", "Playing a ball game with friends: basketball, badminton, volleyball.");
    l.word("常常");
    l.dialogue(
      "Do you like singing?",
      [
        ["Friend", "你 喜歡 唱歌 嗎 ？", "Do you like singing?"],
        ["You", "很 喜歡 ！", "I love it!"],
        ["Friend", "我們 週末 去 KTV 唱歌 吧 ！", "Let's go sing at KTV this weekend!"],
      ],
      "KTV is Taiwan's karaoke: a private room for your group, paid by the hour, often until late at night.",
    );
    l.hear("我們 去 KTV 唱歌 吧 ！", "Let's go sing at KTV!", ["Do you like singing?", "I sing at home.", "Let's go see a movie!"]);
    l.match(["週末", "爬山", "耍廢", "電影", "唱歌", "打球"]);
    l.pick("Which one is not something you do?", "週末", ["爬山", "唱歌", "打球"], {
      grid: true,
      explain: "週末 is the weekend itself. The other three are things to do with it.",
    });

    l.cloze("我 常常 [看] 電影 。", "I often watch movies.", ["去", "是", "叫"]);
    l.toEn("我 喜歡 看 電影 。", "I like watching movies.", ["singing", "don't", "go"]);
    l.listen("他 週末 常常 去 打球 。", "He often plays ball at the weekend.", ["爬山", "唱歌", "我們"]);
    l.toZh("我 喜歡 在 家 耍廢 。", "I like lazing around at home.", ["去", "爬山", "常常"]);
    l.toZh("週末 我們 去 KTV 唱歌 吧 ！", "This weekend, let's go sing at KTV!", ["電影", "爬山", "常常"]);
  },
);
