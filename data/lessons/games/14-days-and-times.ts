import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "禮拜一 — days and times",
    canDo: "Name the days of the week and the time of day, and say when: 禮拜五晚上, 後天早上.",
    unit: 2,
  },
  (l) => {
    l.word(
      "禮拜一",
      "禮拜 is week, and the days are numbered from Monday: 禮拜一 is day one. Textbooks and signs often say 星期一 — same days, same numbers.",
    );
    l.word("禮拜二", "Day two: Tuesday.");
    l.word("禮拜三", "Day three: Wednesday.");
    l.pick("Which day comes next?", "禮拜二", ["禮拜三", "禮拜天"], { stem: "禮拜一", grid: true });

    l.word("禮拜四", "Day four: Thursday.");
    l.word("禮拜五", "Day five: Friday.");
    l.word("禮拜六", "Day six: Saturday. Sunday is not day seven: it is 禮拜天.");
    l.match(["禮拜一", "禮拜三", "禮拜四", "禮拜五", "禮拜六", "禮拜天"]);
    l.pick("Which one also means Sunday?", "星期天", ["禮拜六", "明天", "禮拜一"], { stem: "禮拜天", grid: true });

    l.word("後天", "The day after tomorrow. Count forward: 今天, 明天, 後天.");
    l.pick("Answer the question.", "禮拜五", ["禮拜四", "禮拜六", "禮拜一"], {
      stem: zh("今天 禮拜三 ， 後天 呢 ？"),
      grid: true,
      tests: ["後天", "禮拜五"],
      explain: "Wednesday, then Thursday is 明天 and Friday is 後天.",
    });
    l.match(["早上", "中午", "下午", "晚上", "明天", "後天"]);
    l.pick("Odd one out: which one is not a time of day?", "明天", ["早上", "中午", "晚上"], { grid: true });
    l.hear("禮拜五 晚上 見 ！", "See you Friday evening!", ["See you Thursday evening!", "See you Friday morning!", "See you tomorrow evening!"], "Your friend says this. When will you meet?");
    l.means("中午", ["morning", "afternoon", "evening"]);
    l.which("禮拜四", ["禮拜二", "禮拜六", "禮拜天"]);
    l.cloze("今天 禮拜一 ， 明天 [禮拜二] 。", "Today is Monday; tomorrow is Tuesday.", ["禮拜三", "禮拜天", "後天"]);

    l.toEn("禮拜六 早上 見 。", "See you Saturday morning.", ["Sunday", "evening", "tomorrow"]);
    l.listen("我 明天 下午 去 。", "I'm going tomorrow afternoon.", ["早上", "後天", "禮拜天"]);
    l.toZh("禮拜天 晚上 見 ！", "See you Sunday evening!", ["禮拜六", "早上", "明天"]);
  },
);
