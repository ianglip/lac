import { lesson, simp, zh } from "../lib/author";

export default lesson(
  {
    title: "夜市、颱風假 — only in Taiwan",
    canDo: "Talk about night markets, breakfast shops, drink stands, EasyCards and typhoon days off.",
    unit: 1,
  },
  (l) => {
    l.word("夜市", "A night market: food stalls, games and shopping after dark.");
    l.word("便利商店", "7-Eleven, FamilyMart and friends, on almost every corner. The mainland says 便利店.");
    l.word("早餐店", "A breakfast shop: egg crêpes, sandwiches, rice balls, soy milk. Lots of people in Taiwan buy breakfast on the way to work.");
    l.pick("You know this word from the mainland. What does Taiwan say?", "便利商店", ["夜市", "早餐店"], { stem: simp("便利店"), grid: true });
    l.pick("It's 10 p.m. You want stall food and games. Where do you go?", "夜市", ["早餐店", "便利商店"], { grid: true });
    l.which("早餐店", ["夜市", "便利商店"]);

    l.word("手搖飲", "Drinks from a drink stand: bubble tea, fruit tea, and you choose the sugar and the ice. A cup is NT$40–80.");
    l.word("悠遊卡", "The tap card for the MRT, buses and YouBike — it pays at convenience stores too.");
    l.hear("我 用 悠遊卡 。", "I'll pay with my EasyCard.", ["I'd like a bubble tea.", "I'm at the night market.", "I don't have an EasyCard."]);
    l.pick("Which one can you drink?", "手搖飲", ["悠遊卡", "夜市", "早餐店"], { grid: true });

    l.word("颱風假", "When a typhoon is coming, cities call off work and school for the day. People watch for the announcement the evening before.");
    l.word("讚", "Great! Say it with a thumbs-up. It is also the name of Facebook's Like button in Taiwan.");
    l.word("機車{|annoying (slang)}", "You know it as scooter. Between friends it also means annoying: 你很機車 — you're so annoying!");
    l.pick("A typhoon is coming. The city calls off school and work tomorrow. What do you get?", "颱風假", ["手搖飲", "夜市"], { grid: true });
    l.pick("Your friend sends you a great photo. What do you reply?", zh("讚 ！"), [zh("我 用 悠遊卡 。"), zh("我們 去 夜市 吧 。")], { tests: ["讚"] });
    l.hear("你 很 機車{|annoying (slang)} ！", "You're so annoying!", ["You ride a scooter!", "You're great!", "You're at the night market!"]);
    l.match(["夜市", "便利商店", "早餐店", "手搖飲", "悠遊卡", "颱風假"]);
    l.listen("我們 去 夜市 吧 。", "Let's go to the night market.", ["早餐店", "搭"]);
    l.toZh("明天 有 颱風假 嗎 ？", "Is there a typhoon day off tomorrow?", ["夜市", "去", "很"]);
  },
);
