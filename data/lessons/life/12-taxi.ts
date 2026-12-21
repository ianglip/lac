import { label, lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "計程車 — just stop up ahead",
    canDo: "Tell a taxi driver where to go and where to stop, ask the fare, and pay by EasyCard.",
    unit: 2,
    assumes: ["台北車站"],
  },
  (l) => {
    l.word("計程車", "A taxi. In Taipei you can wave one down almost anywhere.");
    l.word("小黃", "Taiwan's taxis are yellow, so everyone calls them 小黃, little yellow.");
    l.word("麻煩", "Literally trouble. 麻煩 + a request is the polite please you hear everywhere.");
    l.word("地址", "An address. Easiest move: show it on your phone and say 麻煩到這個地址.");
    l.dialogue("Getting in", [
      ["Driver", "你好 ， 去 哪裡 ？", "Hi — where to?"],
      ["You", "麻煩 到 這 個 地址 。", "This address, please."],
      ["Driver", "好{|OK} 。", "OK."],
      ["Or", "麻煩 到 台北車站 。", "Taipei Main Station, please."],
    ]);
    l.hear("麻煩 到 這 個 地址 。", "This address, please.", ["What's your address?", "Is this address far?", "Is this your taxi?"]);
    l.means("小黃", ["a bus", "a scooter", "a convenience store"], "a taxi");
    l.pick("The driver asks where you're going. What do you say?", zh("麻煩 到 台北車站 。"), [zh("台北車站 在 哪裡 ？"), zh("這 是 台北車站 嗎 ？")], {
      say: "去 哪裡 ？",
      tests: ["麻煩"],
    });

    l.word("前面", "Ahead; in front.");
    l.word("停", "To stop.");
    l.dialogue(
      "Getting out",
      [
        ["You", "前面 停 就 好 。", "Just stop up ahead."],
        ["Driver", "好{|OK} 。", "OK."],
        ["You", "多少 錢 ？", "How much is it?"],
        ["Driver", "一百八十{yì bǎi bā shí|a hundred and eighty} 塊 。", "A hundred and eighty."],
      ],
      "就好 — that'll do — keeps it relaxed: anywhere up ahead is fine. Many taxis take EasyCard as well as cash.",
    );
    l.hear("前面 停 就 好 。", "Just stop up ahead.", ["Go straight ahead.", "Is it up ahead?", "Don't stop here."]);
    l.cloze("前面 [停] 就 好 。", "Just stop up ahead.", ["搭", "去", "地址"]);
    l.pick("You ask the fare, and the driver answers. How much is it?", label("NT$180"), [label("NT$108"), label("NT$1,800")], {
      say: "一百八十{yì bǎi bā shí|a hundred and eighty} 塊 。",
      tests: ["塊"],
    });
    l.pick("You'd like to pay with your EasyCard. What do you ask the driver?", zh("可以 用 悠遊卡 嗎 ？"), [zh("悠遊卡 多少 錢 ？"), zh("你 有 悠遊卡 嗎 ？")], {
      tests: ["悠遊卡"],
    });
    l.match(["計程車", "麻煩", "地址", "前面", "停"]);
    l.toZh("麻煩 到 台北車站 。", "Taipei Main Station, please.", ["停", "前面", "地址"]);
    l.toZh("我 在 這裡 下車 。", "I'll get out here.", ["前面", "停", "上車"]);
    l.listen("司機 ， 前面 停 就 好 ， 謝謝 。", "Driver, just stop up ahead, thanks.", ["這裡", "地址", "上車"]);
  },
);
