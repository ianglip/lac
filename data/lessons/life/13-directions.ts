import { label, lesson } from "../lib/author";

export default lesson(
  {
    title: "怎麼走？ — asking the way",
    canDo: "Ask how to get somewhere and follow the answer: straight on, left, right, at the lights.",
    unit: 2,
  },
  (l) => {
    l.word("直走", "Go straight on.");
    l.word("路口", "An intersection — literally a road's mouth.");
    l.word("左轉", "Turn left.");
    l.word("右轉", "Turn right.");
    l.dialogue(
      "Where's the MRT?",
      [
        ["You", "請問 ， 捷運 站 怎麼 走 ？", "Excuse me, how do I get to the MRT station?"],
        ["Local", "直走 ， 第二 個 路口 右轉 。", "Go straight, then right at the second intersection."],
        ["You", "第二 個 路口 右轉 ？", "Right at the second intersection?"],
        ["Local", "對 。", "That's right."],
      ],
      "Place + 怎麼走？ — how do I walk there? — is the everyday way to ask. Saying the key part back is normal, and it shows you got it.",
    );
    l.hear("直走 ， 第二 個 路口 右轉 。", "Go straight, then turn right at the second intersection.", [
      "Go straight, then turn left at the second intersection.",
      "Turn right, then go straight for two blocks.",
      "Go straight — it's at the second intersection.",
    ]);
    l.pick("Which way does this send you?", label("→ right"), [label("← left"), label("↑ straight on")], { stem: "右轉", tests: ["右轉"], grid: true });
    l.which("左轉", ["右轉", "直走"]);

    l.word("紅綠燈", "Traffic lights — red-green lights.");
    l.word("對面", "Across the street; opposite.", { 對: "facing", 面: "side" });
    l.word("旁邊", "Next to; beside. 在…旁邊: next to ….");
    l.word("走路", "To walk; on foot.");
    l.dialogue("And the bus stop?", [
      ["You", "請問 ， 公車站 在 哪裡 ？", "Excuse me, where's the bus stop?"],
      ["Local", "在 對面 ， 紅綠燈 旁邊 。", "Across the street, next to the traffic lights."],
      ["You", "捷運 站 呢 ？", "And the MRT station?"],
      ["Local", "直走 ， 走路 五 分鐘 。", "Straight on — five minutes on foot."],
    ]);
    l.hear("在 對面 。", "It's across the street.", ["It's next to it.", "It's straight ahead.", "It's at the intersection."]);
    l.match(["直走", "路口", "左轉", "紅綠燈", "對面", "旁邊"]);
    l.cloze("第二 個 路口 [左轉] 。", "Turn left at the second intersection.", ["右轉", "直走", "對面"]);
    l.cloze("公車站 在 紅綠燈 [旁邊] 。", "The bus stop is next to the traffic lights.", ["對面", "路口", "走路"]);
    l.toZh("走路 五 分鐘 。", "Five minutes on foot.", ["十", "直走", "路口"]);
    l.toZh("請問 ， 捷運 站 怎麼 走 ？", "Excuse me, how do I get to the MRT station?", ["直走", "路口", "右轉"]);
    l.listen("直走 ， 過 紅綠燈 ， 第二 個 路口 左轉 。", "Go straight, past the lights, then left at the second intersection.", ["右轉", "對面", "旁邊"]);
  },
);
