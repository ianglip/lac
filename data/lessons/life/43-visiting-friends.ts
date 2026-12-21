import { lesson, zh } from "../lib/author";

// 要 asking or answering whether something is needed (要脫鞋嗎？ 要。).
const YAO = "要{|need to}";

export default lesson(
  {
    title: "打擾了 — at a friend's home",
    canDo: "Be a good guest: answer the welcome, take off your shoes, sit down, accept tea, say thanks.",
    unit: 5,
  },
  (l) => {
    l.word("歡迎");
    l.word("進", "To come in. 請進: please come in.");
    l.word("打擾", "To disturb. 打擾了 (“sorry to bother you”) is what a guest says stepping into someone's home.");
    l.dialogue("At the door", [
      ["Friend", "歡迎 ！ 請 進 。", "Welcome! Come in."],
      ["You", "打擾 了 。", "Sorry to bother you."],
    ]);
    l.pick("Your friend opens the door and says this. What do you say?", zh("打擾 了 。"), [zh("歡迎 ！"), zh("請 進 。")], {
      say: "歡迎 ！ 請 進 。",
      tests: ["打擾"],
    });

    l.word("脫鞋", "To take off your shoes. In most homes in Taiwan, shoes come off at the door.");
    l.word("拖鞋", "Indoor slippers. Hosts often keep a few pairs by the door. 拖鞋 sounds just like 脫鞋.");
    l.dialogue("Shoes off", [
      ["You", `${YAO} 脫鞋 嗎 ？`, "Should I take off my shoes?"],
      ["Friend", `${YAO} ， 這裡 有 拖鞋 。`, "Yes, there are slippers here."],
    ]);
    l.hear(`${YAO} 脫鞋 嗎 ？`, "Should I take off my shoes?", ["Can I sit here?", "May I come in?", "Would you like some tea?"]);

    l.word("隨便", "As you like. 隨便坐: sit anywhere.");
    l.word("客氣", "Polite, formal. A host says 不要客氣: don't stand on ceremony, make yourself at home.");
    l.word("不客氣", "You're welcome: the reply to 謝謝.");
    l.dialogue("Make yourself at home", [
      ["Friend", "隨便 坐 ， 不 要 客氣 。", "Sit anywhere, make yourself at home."],
      ["Friend", "請 喝 茶 。", "Have some tea."],
      ["You", "謝謝 ！", "Thank you!"],
      ["Friend", "不客氣 。", "You're welcome."],
    ]);
    l.match(["歡迎", "進", "打擾", "脫鞋", "拖鞋", "隨便"]);
    l.which("不客氣", ["打擾", "脫鞋", "隨便"]);
    l.pick("Your friend brings you tea and you say this. What does your friend say back?", zh("不客氣 。"), [zh("打擾 了 。"), zh("請 進 。")], {
      say: "謝謝 ！",
      tests: ["不客氣"],
    });
    l.cloze("隨便 坐 ， 不 要 [客氣] 。", "Sit anywhere, make yourself at home.", ["打擾", "歡迎", "拖鞋"]);
    l.toEn("要 喝 茶 嗎 ？", "Would you like some tea?", ["shoes", "come", "in"]);
    l.listen("這裡 有 拖鞋 。", "There are slippers here.", ["茶", "進"]);
    l.toZh(`${YAO} 脫鞋 嗎 ？`, "Should I take off my shoes?", ["拖鞋", "進"]);
    l.toZh("歡迎 ！ 請 進 ， 隨便 坐 。", "Welcome! Come in and sit anywhere.", ["打擾", "客氣"]);
  },
);
