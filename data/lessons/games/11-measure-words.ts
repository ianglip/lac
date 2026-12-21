import { lesson } from "../lib/author";

export default lesson(
  {
    title: "一杯、一碗 — measure words",
    canDo: "Pick the right measure word for cups, bowls, bottles, paper, books, clothes and portions.",
    unit: 2,
  },
  (l) => {
    l.word("杯", "Anything in a cup or a glass: 一杯咖啡, 一杯水, 一杯茶.");
    l.word("碗", "Anything in a bowl: 一碗飯, 一碗麵, 一碗湯. At a noodle stall, noodles and soup come by the 碗.");
    l.word("瓶", "Bottles: 一瓶水. Water poured into a glass is 一杯水; from the fridge at a convenience store, 一瓶水.");
    l.match(["杯", "碗", "瓶", "飯", "湯", "牛奶"]);
    l.pick("Which measure word goes with this?", "碗", ["杯", "瓶"], { stem: "飯", grid: true });
    l.hear("我 要 一 瓶 水 。", "I'd like a bottle of water.", ["I'd like a glass of water.", "I'd like a bowl of soup.", "I'd like a cup of tea."]);

    l.word("張", "Flat things: 一張紙 (a sheet of paper), 一張桌子 (a table), a ticket, a photo.");
    l.word("本", "Books: 一本書.");
    l.word("件", "Clothes: 一件衣服 — a shirt, a jacket, a dress.");
    l.pick("Which measure word goes with this?", "本", ["張", "件", "碗"], { stem: "書", grid: true });
    l.pick("Which measure word goes with this?", "件", ["本", "張", "杯"], { stem: "衣服", grid: true });
    l.pick("Which measure word goes with this?", "張", ["本", "瓶", "碗"], { stem: "紙", grid: true });
    l.cloze("我 要 一 [杯] 咖啡 。", "I'd like a cup of coffee.", ["碗", "張", "本"]);
    l.pick("Odd one out: which one doesn't go with this measure word?", "衣服", ["咖啡", "茶", "牛奶"], { stem: "杯", grid: true, tests: ["杯"] });

    l.word("份", "A portion or set of food. At a stall, point and ask: 這個一份多少錢？ — how much for one portion?");
    l.cloze("這個 一 [份] 多少錢 ？", "How much is one portion of this?", ["本", "件", "張"]);
    l.means("件", ["(measure word: books)", "bottle; a bottle of", "bowl; a bowl of"]);
    l.match(["張", "本", "件", "份", "書", "紙"]);

    l.toZh("我 要 兩 杯 咖啡 。", "I'd like two cups of coffee.", ["碗", "瓶", "二"]);
    l.listen("這 件 衣服 很 便宜 。", "This piece of clothing is cheap.", ["張", "本", "貴"]);
    l.toZh("我 要 兩 碗 麵 。", "I'd like two bowls of noodles.", ["杯", "本", "二"]);
  },
);
