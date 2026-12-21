import { label, lesson } from "../lib/author";

export default lesson(
  {
    title: "騎車 — YouBikes and scooters",
    canDo: "Rent and return a YouBike, ride on the back of a friend's scooter, and ask for a helmet.",
    unit: 2,
  },
  (l) => {
    l.word("腳踏車", "A bicycle. YouBike is the shared bike you see at stands all over the city.");
    l.word("騎", "To ride something you sit astride: a bike or a scooter.");
    l.word("借車", "To take out a bike — literally borrow a vehicle. YouBike's own word for it.");
    l.word("還車", "To return the bike. Any YouBike stand with a free dock will take it.", { 還: "to give back" });
    l.dialogue(
      "Let's ride",
      [
        ["Friend", "我們 騎 YouBike 去 吧 ！", "Let's ride YouBikes there!"],
        ["You", "好{|OK} ！ 在 哪裡 借車 ？", "OK! Where do we get the bikes?"],
        ["Friend", "捷運 站 出口 有 。 用 悠遊卡 借車 。", "There's a stand at the MRT exit. You rent one with your EasyCard."],
      ],
      "YouBike takes an EasyCard once you've registered the card with YouBike.",
    );
    l.hear("在 哪裡 借車 ？", "Where do we get the bikes?", ["Where do we return the bikes?", "Where's the MRT exit?", "Can we ride there?"]);
    l.dialogue(
      "End of the ride",
      [
        ["You", "在 哪裡 還車 ？", "Where do we return the bikes?"],
        ["Friend", "這裡 就 可以 。", "Right here is fine."],
      ],
    );
    l.cloze("在 哪裡 [還車] ？", "Where do we return the bikes?", ["借車", "上車", "轉車"]);

    l.word("機車", "A scooter: Taiwan's everyday ride. Slang bonus: 機車 also means annoying, as in 你很機車！");
    l.word("載", "To carry. 我載你: I'll give you a ride.");
    l.word("安全帽", "A helmet — literally a safety hat.");
    l.word("戴", "To wear on your head or face: a helmet, a hat, glasses. Don't mix it up with 載.");
    l.dialogue(
      "A ride home",
      [
        ["Friend", "我 騎 機車 載 你 。", "I'll give you a ride on my scooter."],
        ["You", "好{|OK} ， 有 安全帽 嗎 ？", "Great. Do you have a helmet?"],
        ["Friend", "有 ， 你 戴 這 個 。", "Yes, wear this one."],
      ],
      "Helmets are the law on a scooter, for the passenger too.",
    );
    l.hear("我 騎 機車 載 你 。", "I'll give you a ride on my scooter.", [
      "Can you give me a ride on your scooter?",
      "I'll ride my bike to your place.",
      "Let's take a taxi.",
    ]);
    l.which("安全帽", ["機車", "腳踏車"]);
    l.pick("Your friend hands you a helmet and says this. What does it mean?", label("Wear this one"), [label("Ride this one"), label("Carry this one")], {
      say: "你 戴 這 個 。",
      tests: ["戴"],
    });
    l.match(["腳踏車", "騎", "借車", "還車", "機車", "安全帽"]);
    l.cloze("我 騎 機車 [載] 你 。", "I'll give you a ride on my scooter.", ["戴", "借車", "到"]);
    l.toZh("你 有 安全帽 嗎 ？", "Do you have a helmet?", ["戴", "機車", "騎"]);
    l.toZh("我 騎 機車 載 你 。", "I'll give you a ride on my scooter.", ["戴", "腳踏車", "搭"]);
    l.listen("我們 騎 腳踏車 去 ， 在 捷運 站 還車 。", "We'll bike there and return the bikes at the MRT station.", ["借車", "機車", "搭"]);
  },
);
