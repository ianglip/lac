import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "我吃素 — what I don't eat",
    canDo: "Say you're vegetarian or skip beef, cilantro or spice, and ask if a dish has meat.",
    unit: 1,
  },
  (l) => {
    l.word("肉", "Meat. In dish names, 肉 on its own usually means pork: 滷肉飯 is braised pork rice.");
    l.word("豬肉", "Pork: pig + meat.");
    l.word("牛肉", "Beef. Some older Taiwanese don't eat it — a farming-family custom of gratitude to the ox that worked the fields.");
    l.word("素", "Vegetarian. 我吃素 — I'm vegetarian. Taiwan has plenty of vegetarian eateries: look for 素 on the sign.");
    l.dialogue(
      "Is there meat in it?",
      [
        ["You", "老闆 ， 這個 有 肉 嗎 ？", "Boss, does this have meat in it?"],
        ["Owner", "有 ， 有 豬肉 。", "Yes, there's pork."],
        ["You", "我 吃 素 。 有 素 的{|the … one} 嗎 ？", "I'm vegetarian. Do you have a vegetarian one?"],
        ["Owner", "有 ， 這個 是 素 的{|the … one} 。", "Yes, this one is vegetarian."],
      ],
      "有 answers a 有…嗎 question: yes, there is. 素的 is “a vegetarian one”.",
    );
    l.hear("這個 有 肉 嗎 ？", "Does this have meat in it?", ["Is this beef?", "Is this spicy?", "How much is this?"]);
    l.pick("You don't eat meat. What do you tell the owner?", zh("我 吃 素 。"), [zh("我 不 吃 辣 。"), zh("我 要 肉 。")], { tests: ["素"] });
    l.means("素", ["pork", "spicy", "beef"]);

    l.word("香菜", "Cilantro. It goes on lots of soups and snacks here. If you don't want it, say 不要香菜.");
    l.dialogue("No cilantro, no beef", [
      ["Owner", "要 香菜 嗎 ？", "Do you want cilantro?"],
      ["You", "不 要 香菜 ， 謝謝 。", "No cilantro, thanks."],
      ["Friend", "我 不 吃 牛肉 ， 也 不 吃 辣 。", "I don't eat beef, and I don't eat spicy food either."],
    ]);
    l.which("香菜", ["牛肉", "豬肉", "白飯"]);
    l.match(["肉", "豬肉", "牛肉", "素", "香菜", "辣"]);
    l.pick("Which one is not meat?", "香菜", ["豬肉", "牛肉", "肉"], { grid: true });
    l.cloze("我 不 吃 [牛肉] 。", "I don't eat beef.", ["香菜", "素", "白飯"]);
    l.cloze("不 要 [香菜] ， 謝謝 。", "No cilantro, thanks.", ["素", "豬肉", "白飯"]);
    l.toEn("這個 有 豬肉 嗎 ？", "Does this have pork in it?", ["beef", "meat", "not"]);
    l.listen("我 不 吃 牛肉 ， 也 不 吃 辣 。", "I don't eat beef, and I don't eat spicy food either.", ["豬肉", "要", "香菜"]);
    l.toZh("我 吃 素 。 這個 有 肉 嗎 ？", "I'm vegetarian. Does this have meat in it?", ["不", "牛肉", "要"]);
  },
);
