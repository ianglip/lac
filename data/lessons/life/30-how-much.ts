import { label, lesson } from "../lib/author";

export default lesson(
  {
    title: "多少錢 — asking the price",
    canDo: "Ask what something costs, follow a price in 塊, and ask a stall owner for a little off.",
    unit: 4,
  },
  (l) => {
    l.word("老闆", "Boss — what you call whoever runs a stall or a small shop. A woman running it is often called 老闆娘.");
    l.word("多少錢", "The one question for every price: point and ask 這個多少錢？");
    l.word("塊", "Dollar, the way people say it: 一百塊. Signs and receipts write 元; people say 塊.");
    l.dialogue(
      "At a night-market stall",
      [
        ["You", "老闆 ， 這個 多少錢 ？", "Boss, how much is this?"],
        ["Owner", "一百五{yì bǎi wǔ|a hundred and fifty} 。", "A hundred and fifty."],
        ["You", "給 你 兩百{|two hundred} 。", "Here's two hundred."],
        ["Owner", "找{|to give change} 你 五十{|fifty} 。", "Fifty back."],
      ],
      "一百五 is 150, not 105: a digit right after 百 counts tens, so the 十 can be left off (105 is 一百零五). Before 百, two is usually 兩: 兩百.",
    );
    l.hear("這個 多少錢 ？", "How much is this?", ["Do you want this one?", "Is this one cheap?", "How many do you want?"]);
    l.pick("You asked the price. What does the stall owner say it costs?", label("NT$150"), [label("NT$105"), label("NT$15"), label("NT$1,500")], {
      say: "一百五十{yì bǎi wǔ shí|a hundred and fifty} 塊 。",
      tests: ["塊"],
    });
    l.means("老闆", ["customer", "price", "friend"]);

    l.pattern({
      key: "tbcl-080",
      title: "太 … 了 — too …",
      explain: "Put the adjective between 太 and 了: 太貴了 “too expensive”, 太小了 “too small”.",
      examples: [
        ["太 貴 了 ！", "Too expensive!"],
        ["今天 太 熱 了 。", "It's too hot today."],
      ],
    });
    l.dialogue(
      "Asking for a little off",
      [
        ["You", "太 貴 了 ！ 可以 便宜 一點 嗎 ？", "Too expensive! Could you make it a bit cheaper?"],
        ["Owner", "兩 個 兩百{|two hundred} ， 好 不 好 ？", "Two for two hundred, OK?"],
        ["You", "好 ， 我 要 兩 個 。", "OK, I'll take two."],
      ],
      "Ask like this at market and night-market stalls. At chain stores, supermarkets and convenience stores the price is fixed, so don't ask there.",
    );
    l.hear("可以 便宜 一點 嗎 ？", "Could you make it a bit cheaper?", ["Is this the cheapest one?", "Why is it so expensive?", "How much for two?"], "What is the customer asking?");
    l.pick("Where is it normal to ask this?", label("At a market stall"), [label("At 7-Eleven"), label("At a chain supermarket")], {
      say: "可以 便宜 一點 嗎 ？",
      tests: ["便宜"],
    });
    l.cloze("[太] 貴 了 ！", "Too expensive!", ["很", "也", "不"]);
    l.cloze("可以 [便宜] 一點 嗎 ？", "Could you make it a bit cheaper?", ["貴", "多少錢", "塊"]);
    l.match(["老闆", "多少錢", "塊", "便宜", "貴", "太"]);
    l.toEn("這個 太 貴 了 。", "This is too expensive.", ["cheap", "that", "very"]);
    l.toZh("這個 多少錢 ？", "How much is this?", ["太", "塊", "很"]);
    l.listen("可以 便宜 一點 嗎 ？", "Could you make it a bit cheaper?", ["貴", "很", "塊"]);
    l.toZh("我 要 兩 個 。", "I'll take two.", ["一", "多少錢", "很"]);
    l.listen("老闆 ， 太 貴 了 ！ 可以 便宜 一點 嗎 ？", "Boss, that's too expensive! Could you make it a bit cheaper?", ["多少錢", "很", "塊"]);
  },
);
