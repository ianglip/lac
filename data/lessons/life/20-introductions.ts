import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "你好 — names and where you're from",
    canDo: "Give your name, ask someone theirs, say where you're from, and say it's nice to meet them.",
    unit: 3,
    assumes: ["台北", "高雄"],
  },
  (l) => {
    l.word("叫", "我叫… is how you give your name: a first name alone is fine.");
    l.word("名字");
    l.dialogue(
      "Names",
      [
        ["Amy", "你好 ！ 你 叫 什麼 名字 ？", "Hi! What's your name?"],
        ["Ben", "我 叫 Ben 。 你 呢 ？", "I'm Ben. And you?"],
        ["Amy", "我 叫 Amy 。", "I'm Amy."],
      ],
      "Many Taiwanese have an English name and use it with foreigners, so 我叫 Amy is completely normal. 你呢？ throws the question back.",
    );
    l.hear("你 叫 什麼 名字 ？", "What's your name?", ["Where are you from?", "Is your name Amy?", "What do you do?"], "Someone at a party asks you this. What do they want to know?");

    l.word("認識", "To know a person. You use it when you meet someone, too.");
    l.word("高興");
    l.hear("很 高興 認識 你 ！", "Nice to meet you!", ["See you again!", "Do you know him?", "I like your name!"], "Amy says this as you shake hands. What does she mean?");
    l.cloze("很 高興 [認識] 你 ！", "Nice to meet you!", ["名字", "叫", "什麼"]);

    l.word("哪裡");
    l.word("哪", "哪 asks “which”. Don't mix it up with 那 “that”: same syllable, different tone.");
    l.dialogue(
      "Where are you from?",
      [
        ["Amy", "你 是 哪裡 人 ？", "Where are you from?"],
        ["Ben", "我 是 美國 人 。 你 是 台北 人 嗎 ？", "I'm American. Are you from Taipei?"],
        ["Amy", "不 是 ， 我 是 高雄 人 。", "No, I'm from Kaohsiung."],
      ],
      "A place + 人 is a person from there: 美國人 an American, 台北人 someone from Taipei. Between Taiwanese, 你是哪裡人？ asks which city or county you grew up in; to a foreigner it asks which country.",
    );
    l.word("英國", "Many country names end in 國 “country”: 美國, 英國. 你是哪國人？ asks the country outright.");
    l.pick("A new coworker asks you this. Which answer fits?", zh("我 是 英國 人 。"), [zh("我 叫 Amy 。"), zh("很 高興 認識 你 。")], {
      say: "你 是 哪 國 人 ？",
      tests: ["哪", "國", "英國"],
    });
    l.means("哪裡", ["what", "who", "how"]);
    l.match(["叫", "名字", "認識", "高興", "哪裡", "英國"]);

    l.cloze("你 叫 什麼 [名字] ？", "What's your name?", ["哪裡", "人", "英國"]);
    l.toEn("你 是 哪裡 人 ？", "Where are you from?", ["What", "is", "name"]);
    l.listen("我 是 日本 人 。", "I'm Japanese.", ["美國", "叫", "哪"]);
    l.listen("很 高興 認識 你 。", "Nice to meet you.", ["叫", "名字", "是"]);
    l.toZh("你好 ， 我 叫 Ben 。 我 是 美國 人 。", "Hi, I'm Ben. I'm American.", ["英國", "哪", "日本"]);
  },
);
