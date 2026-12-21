import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "你做什麼工作？ — work and study",
    canDo: "Say what you do, where you work, and what time you get off work.",
    unit: 3,
  },
  (l) => {
    l.word("工作", "你做什麼工作？ — literally “you do what work?” — is how people ask what you do.");
    l.word("英文");
    l.word("工程師", "師 marks a trained profession: 老師 teacher, 工程師 engineer.");
    l.dialogue(
      "What do you do?",
      [
        ["Friend", "你 做 什麼 工作 ？", "What do you do?"],
        ["You", "我 是 英文 老師 。 你 呢 ？", "I'm an English teacher. And you?"],
        ["Friend", "我 是 工程師 。", "I'm an engineer."],
      ],
      "For a job, 是 + the job is all you need: 我是老師, 我是學生. No word for “a” or “an”.",
    );
    l.hear("你 做 什麼 工作 ？", "What do you do for work?", ["Where do you work?", "Do you like your job?", "What are you studying?"], "A neighbour asks you this. What do they want to know?");
    l.pick("A neighbour asks this. You're a student. What do you say?", zh("我 是 學生 。"), [zh("我 是 工程師 。"), zh("我 是 英文 老師 。")], {
      say: "你 做 什麼 工作 ？",
      tests: ["學生", "工作"],
    });
    l.means("工程師", ["teacher", "student", "company"]);

    l.word("公司");
    l.word("上班", "To go to work, or to be at work. 下班 is the other end of the day.", { 班: "shift; work" });
    l.word("下班", undefined, { 班: "shift; work" });
    l.word("幾", "幾 asks how many. 幾點？ asks what time.");
    l.dialogue("Where and when?", [
      ["You", "你 在 哪裡 上班 ？", "Where do you work?"],
      ["Friend", "我 在 日本 公司 上班 。", "I work at a Japanese company."],
      ["You", "你 幾 點 下班 ？", "What time do you get off work?"],
      ["Friend", "七 點 。", "Seven."],
    ]);
    l.hear("你 幾 點 下班 ？", "What time do you get off work?", ["What time do you start work?", "Where do you work?", "What time is it?"]);
    l.cloze("我 在 日本 [公司] 上班 。", "I work at a Japanese company.", ["工作", "老師", "下班"]);
    l.match([["工作", "job"], "英文", "工程師", "公司", ["上班", "to go to work"], "下班"]);

    l.cloze("我 六 點 [下班] 。", "I get off work at six.", ["上班", "公司", "工作"]);
    l.toEn("我 是 學生 ， 我 在{|(doing) right now} 學 中文 。", "I'm a student. I'm learning Chinese.", ["teacher", "English", "work"]);
    l.listen("你 在 哪裡 上班 ？", "Where do you work?", ["下班", "做", "公司"]);
    l.toZh("你 做 什麼 工作 ？", "What do you do for work?", ["哪裡", "上班", "叫"]);
    l.toZh("我 是 工程師 ， 七 點 下班 。", "I'm an engineer. I get off work at seven.", ["上班", "老師", "幾"]);
  },
);
