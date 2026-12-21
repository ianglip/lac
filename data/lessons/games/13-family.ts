import { lesson } from "../lib/author";

export default lesson(
  {
    title: "阿公、阿嬤 — the family",
    canDo: "Name the family — brothers, sisters, grandparents — and say who's who in a photo.",
    unit: 2,
  },
  (l) => {
    l.match(["爸爸", "媽媽", "哥哥", "弟弟", "妹妹"]);
    l.word(
      "姊姊",
      "Older sister in Taiwan's standard form. You learned 姐姐: same word, same sound. You'll see 姐姐 in Taiwan too, but dictionaries and schoolbooks use 姊姊.",
    );
    l.pick("Your mom's daughter, older than you. Who is she?", "姊姊", ["妹妹", "媽媽", "弟弟"], { grid: true });
    l.pick("Your dad's son, younger than you. Who is he?", "弟弟", ["哥哥", "爸爸", "妹妹"], { grid: true });
    l.dialogue("Who's in the photo?", [
      ["Friend", "他 是 誰 ？", "Who's he?"],
      ["You", "他 是 我 哥哥 。", "He's my older brother."],
      ["Friend", "她 呢 ？", "And her?"],
      ["You", "她 是 我 姊姊 。", "She's my older sister."],
    ]);
    l.hear("她 是 我 妹妹 。", "She's my younger sister.", ["She's my older sister.", "She's my mom.", "He's my younger brother."], "Your friend points at a photo and says this. Who is it?");

    l.word("爺爺", "Your father's father.");
    l.word("奶奶", "Your father's mother. On its own 奶 is milk; doubled, it's grandma. Your mother's parents are 外公 and 外婆.");
    l.pick("Who is your father's mother?", "奶奶", ["爺爺", "媽媽", "姊姊"], { grid: true });
    l.word("阿公", "Grandpa, the word from Taiwanese. Many people in Taiwan call their grandparents 阿公 and 阿嬤 instead of 爺爺 and 奶奶.");
    l.word("阿嬤", "Grandma, from Taiwanese: 阿公's other half.");
    l.match(["阿公", "阿嬤", "哥哥", "姊姊", "弟弟", "妹妹"]);
    l.pick("Odd one out: who is not male?", "妹妹", ["爺爺", "阿公", "哥哥"], { grid: true });
    l.which("阿嬤", ["阿公", "媽媽", "妹妹"]);
    l.means("爺爺", ["older brother", "dad", "grandma (father's mother)"]);
    l.pick("Grandpa says this, pointing at the woman next to him. Who is she to you?", "阿嬤", ["姊姊", "妹妹", "媽媽"], {
      say: "她 是 我 太太{|wife} 。",
      grid: true,
    });

    l.buildWord("姊姊", "older sister — Taiwan's standard form", ["姐", "妹", "媽"]);
    l.listen("我 有 一 個 哥哥 。", "I have an older brother.", ["兩", "弟弟", "姊姊"]);
    l.toZh("他 是 我 阿公 。", "He's my grandpa.", ["她", "阿嬤", "誰"]);
    l.toZh("我 有 兩 個 妹妹 。", "I have two younger sisters.", ["二", "姊姊", "弟弟"]);
  },
);
