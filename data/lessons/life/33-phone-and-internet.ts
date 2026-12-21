import { label, lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "沒電了 — phones and Wi-Fi",
    canDo: "Buy a prepaid SIM card, ask for the Wi-Fi password, and ask to charge a dead phone.",
    unit: 4,
  },
  (l) => {
    l.word("手機", "手 hand + 機 machine: a mobile phone.");
    l.word("預付卡", "A prepaid SIM card. Phone shops and the airport sell them; bring ID.");
    l.word("網路", "The internet — and the data on your phone.");
    l.word("吃到飽", "Literally “eat till you're full”: an all-you-can-eat buffet, and also an unlimited data plan.", { 到: "until" });
    l.dialogue(
      "At a phone shop",
      [
        ["You", "你好 ， 我 要 買 預付卡 。", "Hi, I'd like to buy a prepaid SIM card."],
        ["Clerk", "網路 要 吃到飽 嗎 ？", "Do you want unlimited data?"],
        ["You", "要 ， 謝謝 。", "Yes, please."],
      ],
      "To say yes to a 要…嗎？ question, answer 要.",
    );
    l.hear("我 要 買 預付卡 。", "I'd like to buy a prepaid SIM card.", ["I'd like to top up my EasyCard.", "My SIM card doesn't work.", "Do you sell phones?"]);
    l.pick("The mainland word for “internet”, in the form you know. What do people in Taiwan say?", "網路", ["手機", "預付卡"], { stem: simp("网络") });
    l.means("吃到飽", ["set meal", "takeaway", "half price"]);

    l.word("沒電", "Out of battery: 沒 no + 電 electricity. 手機沒電了 — my phone is dead.");
    l.word("充電", "To charge a battery: 充 fill + 電 electricity.");
    l.word("密碼", "Password — for the Wi-Fi, your phone, your bank card.");
    l.dialogue(
      "At a café",
      [
        ["You", "我 的 手機 沒電 了 。 可以 充電 嗎 ？", "My phone is dead. Can I charge it?"],
        ["Staff", "可以 。", "Sure."],
        ["You", "Wi-Fi 密碼 是 多少 ？", "What's the Wi-Fi password?"],
        ["Staff", "我 寫 給 你 。", "I'll write it down for you."],
      ],
      "A password is asked for with 是多少？, the question for numbers.",
    );
    l.pick("Your friend says this. What's the problem?", label("Their phone battery is dead"), [label("They lost their phone"), label("They have no internet"), label("They forgot the password")], {
      say: "我 的 手機 沒電 了 。",
      tests: ["沒電"],
    });
    l.cloze("可以 [充電] 嗎 ？", "Can I charge my phone?", ["密碼", "網路", "沒電"]);
    l.cloze("Wi-Fi [密碼] 是 多少 ？", "What's the Wi-Fi password?", ["手機", "充電", "預付卡"]);
    l.match(["手機", "預付卡", "網路", "沒電", "充電", "密碼"]);
    l.toEn("我 的 手機 沒電 了 。", "My phone is dead.", ["lost", "new", "your"]);
    l.listen("網路 要 吃到飽 嗎 ？", "Do you want unlimited data?", ["手機", "密碼", "了"]);
    l.toZh("我 要 買 預付卡 。", "I'd like to buy a prepaid SIM card.", ["手機", "用", "網路"]);
    l.toZh("我 的 手機 沒電 了 。 可以 充電 嗎 ？", "My phone is dead. Can I charge it?", ["網路", "密碼", "很"], {
      accept: ["我 手機 沒電 了 。 可以 充電 嗎 ？"],
    });
  },
);
