import { label, lesson, zh } from "../lib/author";

export default lesson(
  {
    title: "多少錢？ — prices by ear",
    canDo: "Ask 多少錢？ and catch the price, from 十塊 to 一千塊.",
    unit: 2,
  },
  (l) => {
    l.word("多少錢", "The question at every stall and counter. Point and ask: 這個多少錢？");
    l.word("塊", "Dollars, the way people say them: 五十塊 is NT$50. Signs and receipts write 元.");
    l.dialogue(
      "At a stall",
      [
        ["You", "請問 ， 這個 多少錢 ？", "Excuse me, how much is this?"],
        ["Owner", "五十{|fifty} 塊 。", "Fifty dollars."],
        ["You", "好{|OK} ， 我 要 一 個 。", "OK, I'll take one."],
      ],
      "Tens are easy: 二十 is two tens, 五十 is five tens, 八十五 is eight tens and five.",
    );
    l.hear("這個 多少錢 ？", "How much is this?", ["What is this?", "Do you have this?", "Do you want this one?"], "Someone points at a T-shirt and asks this. What do they want to know?");
    l.pick("Listen. Which price did you hear?", label("NT$20"), [label("NT$12"), label("NT$10"), label("NT$2")], {
      say: "二十{|twenty} 塊 。",
      grid: true,
      tests: ["塊"],
    });

    l.word("一百", "A hundred is always 一百 — never 百 on its own.");
    l.word("兩百", "Two hundred is usually 兩百, with 兩, the two for counting things.");
    l.pick("Listen. Which price did you hear?", label("NT$200"), [label("NT$2"), label("NT$20"), label("NT$102")], {
      say: "兩百 塊 。",
      grid: true,
      tests: ["兩百", "塊"],
    });

    l.word("一百五", "Short for 一百五十: after 百, the final 十 is usually dropped in speech. 兩百五 is 250.");
    l.word("一千", "A thousand: one NT$1000 bill.");
    l.pick("Read the price. How much is it?", label("NT$1,000"), [label("NT$100"), label("NT$10"), label("NT$10,000")], {
      stem: zh("一千 塊"),
      grid: true,
      tests: ["一千", "塊"],
    });
    l.match([
      ["十", "10"],
      ["一百", "100"],
      ["一百五", "150"],
      ["兩百", "200"],
      ["一千", "1,000"],
    ]);
    l.hear("一共 一百五 。", "150 dollars altogether.", ["105 dollars altogether.", "50 dollars altogether.", "250 dollars altogether."], "The clerk tells you the total. How much?");
    l.pick("Price war! Which one costs the most?", zh("一千 塊"), [zh("兩百 塊"), zh("一百 塊"), zh("八十{|eighty} 塊")], {
      grid: true,
      tests: ["一千", "兩百", "一百"],
    });
    l.means("多少錢", ["how many people?", "what time is it?", "where is it?"]);
    l.which("兩百", ["一百", "一千", "一百五"]);

    l.toEn("這個 多少錢 ？", "How much is this?", ["many", "that", "what"]);
    l.listen("一共 兩百五{|two hundred and fifty} 。", "250 dollars altogether.", ["一百五", "兩百", "多少錢"]);
    l.listen("這 本 書 三百{|three hundred} 塊 。", "This book is 300 dollars.", ["一百", "一千", "多少錢"]);
    l.toZh("請問 ， 這個 多少錢 ？", "Excuse me, how much is this?", ["那個", "塊", "一共"]);
    l.toZh("一共 一百五 。", "That's 150 dollars altogether.", ["兩百", "一千", "多少錢"]);
  },
);
