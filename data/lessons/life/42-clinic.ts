import { lesson, zh } from "../lib/author";

const DUO = "多{duō|more; a lot}";

export default lesson(
  {
    title: "診所 — seeing a doctor",
    canDo: "Check in at a clinic with your NHI card and tell the doctor you have a fever or a cough.",
    unit: 5,
  },
  (l) => {
    l.word("診所", "A neighbourhood clinic. For a cold or a fever, people in Taiwan often go to a 診所 rather than a hospital.");
    l.word("掛號", "To register at the counter, which puts you in the queue to see the doctor. Every visit starts here.");
    l.word("健保卡", "Your National Health Insurance card. Hand it over every time you see a doctor.");
    l.dialogue("At the counter", [
      ["You", "你好 ， 我 要 掛號 。", "Hi, I'd like to register."],
      ["Receptionist", "好 ， 請 給 我 健保卡 。", "Sure. Your NHI card, please."],
    ]);
    l.hear("請 給 我 健保卡 。", "Your NHI card, please.", ["Please take a seat.", "Do you have an EasyCard?", "Would you like to register?"], "What is the receptionist asking for?");
    l.pick("You walk into a clinic. What do you say at the counter?", zh("你好 ， 我 要 掛號 。"), [zh("你好 ， 我 要 帶 傘 。"), zh("你好 ， 我 要 一 杯 茶 。")], {
      tests: ["掛號"],
    });

    l.word("醫生", "看醫生: to see a doctor.");
    l.word("舒服", "Comfortable; feeling well. 不舒服: not feeling well, the everyday way to say you're ill.");
    l.word("發燒");
    l.word("咳嗽");
    l.dialogue(
      "In the doctor's room",
      [
        ["Doctor", "哪裡 不 舒服 ？", "What's bothering you?"],
        ["You", "我 有 發燒 ， 也 有 咳嗽 。", "I have a fever, and a cough too."],
        ["Doctor", `${DUO} 喝 水 ， ${DUO} 休息 。`, "Drink lots of water and get lots of rest."],
      ],
      "哪裡不舒服？ (literally “where are you not comfortable?”) is how the doctor usually starts. Taiwan Mandarin puts 有 before a symptom: 有發燒, 有咳嗽.",
    );
    l.hear("哪裡 不 舒服 ？", "What's bothering you?", ["Where is the clinic?", "Do you have a fever?", "Where is your NHI card?"], "What is the doctor asking?");
    l.pick("The doctor asks this. You have a fever and a cough. What do you say?", zh("有 ， 也 有 咳嗽 。"), [zh("沒有 ， 我 很 舒服 。"), zh("我 要 掛號 。")], {
      say: "有 發燒 嗎 ？",
      tests: ["發燒", "咳嗽"],
    });
    l.match(["診所", "掛號", "健保卡", "醫生", "發燒", "咳嗽"]);
    l.means("舒服", ["hungry", "busy", "sleepy"]);
    l.cloze("請 給 我 [健保卡] 。", "Your NHI card, please.", ["醫生", "診所", "咳嗽"]);
    l.cloze("我 有 [發燒] 。", "I have a fever.", ["咳嗽", "診所", "掛號"]);
    l.toEn("我 要 看{|to see (a doctor)} 醫生 。", "I need to see a doctor.", ["clinic", "card", "fever"]);
    l.listen(`${DUO} 喝 水 ， ${DUO} 休息 。`, "Drink lots of water and get lots of rest.", ["咳嗽", "發燒"]);
    l.toZh("哪裡 不 舒服 ？", "Where do you feel unwell?", ["發燒", "有"]);
    l.listen("我 有 發燒 ， 也 有 咳嗽 。", "I have a fever, and a cough too.", ["不", "舒服"]);
    l.toZh("你好 ， 我 要 掛號 。 這 是 我 的 健保卡 。", "Hi, I'd like to register. Here's my NHI card.", ["醫生", "給", "診所"]);
  },
);
