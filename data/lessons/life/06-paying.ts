import { lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "買單 — card or cash?",
    canDo: "Ask for the bill, ask whether they take cards, and follow the change being counted back.",
    unit: 1,
  },
  (l) => {
    l.word("買單", "The bill, please — call it out at your table: 不好意思，買單！");
    l.word("刷卡", "To pay by card. Small eateries and night-market stalls are often cash only.");
    l.word("現金", "Cash. Keep some on you for stalls and small shops.");
    l.word("收", "To take, to accept. 只收現金 — cash only.");
    l.dialogue(
      "Card or cash?",
      [
        ["You", "不好意思 ， 買單 。", "Excuse me, the bill please."],
        ["Server", "一共 三百五十{|three hundred fifty} 塊 。", "Three hundred and fifty dollars altogether."],
        ["You", "可以 刷卡 嗎 ？", "Can I pay by card?"],
        ["Server", "不好意思 ， 我們 只 收 現金 。", "Sorry, we only take cash."],
      ],
      "不好意思 opens the request, and it softens the bad news too.",
    );
    l.hear("可以 刷卡 嗎 ？", "Can I pay by card?", ["Can I pay in cash?", "Can I have the bill?", "Can I have a bag?"]);
    l.hear("我們 只 收 現金 。", "We only take cash.", ["We don't take cash.", "We take cards too.", "We only take EasyCard."], "The server says this. What does it mean?");
    l.means("刷卡", ["cash", "to give change", "to order (food)"]);

    l.word("結帳", "To pay up at a counter: 老闆，結帳。 At your table, 買單 works too.");
    l.word("找", "On its own: to look for. At the till: to give change. 找你五十 — fifty back to you.");
    l.dialogue(
      "Change",
      [
        ["You", "老闆 ， 結帳 。", "Boss, I'd like to pay."],
        ["Owner", "一共 三百五十{|three hundred fifty} 塊 。", "Three hundred and fifty altogether."],
        ["Owner", "收 你 四百{|four hundred} ， 找 你 五十{|fifty} 。", "That's four hundred from you, fifty back."],
        ["You", "謝謝 。", "Thanks."],
      ],
      "Cashiers say both numbers aloud: what they took, then your change.",
    );
    l.pick(
      "The bill is NT$350 and you hand over NT$400. What does the cashier say?",
      zh("收 你 四百{|four hundred} ， 找 你 五十{|fifty} 。"),
      [zh("收 你 五十{|fifty} ， 找 你 四百{|four hundred} 。"), zh("收 你 三百五十{|three hundred fifty} ， 找 你 五十{|fifty} 。")],
      { tests: ["收", "找"] },
    );
    l.match(["買單", "刷卡", "現金", "收", "找"]);
    l.cloze("我們 只 收 [現金] 。", "We only take cash.", ["刷卡", "買單", "找"]);
    l.cloze("收 你 四百{|four hundred} ， [找] 你 五十{|fifty} 。", "That's four hundred from you, fifty back.", ["收", "只", "買單"]);
    l.toEn("不好意思 ， 買單 。", "Excuse me, the bill please.", ["card", "cash", "change"]);
    l.listen("一共 三百五十{|three hundred fifty} 塊 。", "Three hundred and fifty dollars altogether.", ["四百{|four hundred}", "五十{|fifty}", "找"]);
    l.toZh("不好意思 ， 我們 只 收 現金 。", "Sorry, we only take cash.", ["刷卡", "找", "不"]);
    l.toZh("老闆 ， 結帳 。 可以 刷卡 嗎 ？", "Boss, I'd like to pay. Can I pay by card?", ["現金", "只", "找"]);
  },
);
