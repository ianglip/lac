import { label, lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "傳統市場 — fruit by the catty",
    canDo: "Ask the price of fruit by the catty at a market stall, buy some, and thank the owner for a freebie.",
    unit: 4,
  },
  (l) => {
    l.word("傳統市場", "The traditional market: stalls of fruit, vegetables, meat and fish, busiest in the morning.");
    l.word("芒果", "Summer is mango season — and the season for 芒果冰, mango shaved ice.");
    l.word("香蕉");
    l.word("鳳梨", "The mainland says 菠蘿; Taiwan says 鳳梨, the fruit in 鳳梨酥, pineapple cake.");
    l.word("芭樂", "Guava. In Taiwan it is eaten green and crunchy, often with a sprinkle of plum powder.");
    l.pick("The mainland word, in the form you know. What do people in Taiwan say?", "鳳梨", ["芒果", "香蕉", "芭樂"], { stem: simp("菠萝") });
    l.match(["芒果", "香蕉", "鳳梨", "芭樂"]);

    l.word("斤", "A catty: 600 grams in Taiwan (500 on the mainland). Market fruit and vegetables are priced by the 斤.");
    l.dialogue(
      "At the fruit stall",
      [
        ["You", "老闆 ， 芒果 一 斤 多少錢 ？", "Boss, how much is a catty of mangoes?"],
        ["Owner", "一 斤 八十{|eighty} 。", "Eighty a catty."],
        ["You", "我 要 兩 斤 。", "I'll take two catties."],
      ],
      "Name the fruit, then ask: 芒果一斤多少錢？ You will also hear stall owners asked 怎麼賣？ — how are they sold?",
    );
    l.hear("芒果 一 斤 多少錢 ？", "How much is a catty of mangoes?", ["How many mangoes do you want?", "Are the mangoes sweet?", "Two catties of mangoes, please."]);
    l.pick("You want two catties. How much will that be?", label("NT$160"), [label("NT$80"), label("NT$40"), label("NT$180")], {
      say: "一 斤 八十{|eighty} 。",
      tests: ["斤"],
    });

    l.word("送", "To give as a gift. At the market, 送你 means “it's on me”: a little extra for a good customer.");
    l.dialogue("Paying", [
      ["Owner", "兩 斤 一百六{yì bǎi liù|a hundred and sixty} 。", "Two catties, a hundred and sixty."],
      ["Owner", "這個 芭樂 送 你 。", "And this guava's on me."],
      ["You", "謝謝 老闆 ！", "Thanks, boss!"],
    ]);
    l.pick("As you pay, the owner hands you a guava and says this. What does it mean?", label("It's free — a gift for you"), [label("It costs extra"), label("Guavas are sold out"), label("Please pay for it first")], {
      say: "這個 芭樂 送 你 。",
      tests: ["送"],
    });
    l.means("傳統市場", ["night market", "supermarket", "convenience store"]);
    l.hear("我 去 傳統市場 買 水果 。", "I'm going to the traditional market to buy fruit.", ["I'm buying fruit at the supermarket.", "The fruit at the market is cheap.", "I went to the night market for fruit."]);
    l.cloze("老闆 ， 香蕉 一 [斤] 多少錢 ？", "Boss, how much is a catty of bananas?", ["塊", "送", "太"]);
    l.toEn("我 要 兩 斤 香蕉 。", "I'd like two catties of bananas.", ["one", "mangoes", "free"]);
    l.listen("這個 芭樂 送 你 。", "This guava's on me.", ["香蕉", "斤", "我"]);
    l.toZh("我 要 兩 斤 芒果 。", "I'd like two catties of mangoes.", ["個", "鳳梨", "送"], { accept: ["芒果 我 要 兩 斤 。"] });
    l.listen("老闆 ， 芒果 一 斤 多少錢 ？ 我 要 兩 斤 。", "Boss, how much is a catty of mangoes? I'll take two catties.", ["個", "塊", "送"]);
  },
);
