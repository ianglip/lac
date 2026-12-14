import { bare, lesson, oracle, simp } from "../lib/author";

export default lesson(
  {
    title: "言 — the speech radical",
    canDo: "Spot 言 in a character, read 說 話 請 謝, and ask someone to say it again, slower.",
  },
  (l) => {
    l.radical("言", {
      position: "left side",
      as: "訁",
      note:
        "A mouth 口 with strokes stacked on top. On the left of a character it is squeezed narrow and tells you the character is about speaking. " +
        "Simplified cut it down to the two-stroke 讠 you know from 说, 请 and 谢.",
      examples: ["說", "話", "請", "謝", "語", "誰"],
    });
    l.etym("言", {
      kind: "attested",
      meaning: "speech; words",
      parts: { 舌: "tongue, coming out of a mouth" },
      story:
        "On oracle bones 言 is a tongue sticking out of a mouth — the same drawing as 舌 “tongue”, with one extra line on top for what the tongue produces: speech. " +
        "The strokes above 口 are what is left of that tongue.",
    });
    l.pick("Which oracle-bone drawing became 言?", oracle("言"), [oracle("口"), oracle("目"), oracle("耳")], {
      grid: true,
      explain: "口 is the bare mouth, 目 an eye, 耳 an ear. 言 is the mouth with a tongue coming out.",
    });

    l.etym("說", {
      kind: "attested",
      meaning: "to speak",
      parts: { 言: "speech — the meaning", 兌: "duì — once close in sound to shuō" },
      story:
        "言 says what the character is about; 兌 was chosen for its sound. 兌 is itself an old picture of words spreading (八) from a person's mouth (口 over 人), so both halves speak. " +
        "The sounds have drifted apart since: 兌 is now duì, 說 is shuō.",
    });
    l.etym("話", {
      kind: "attested",
      meaning: "speech; talk",
      parts: { 言: "speech — the meaning", "𠯑": "stands where the old sound part was" },
      shown: { "𠯑": "舌" },
      story:
        "言 for the meaning again. The right side began as a separate sound part that scribes came to write exactly like 舌 “tongue”. " +
        "So the tongue in 話 is a look-alike, not the origin — which does not stop it being a good way to remember the character.",
    });
    l.pick("You know this one. Which is its traditional form?", bare("說"), [bare("話"), bare("請"), bare("謝")], {
      stem: simp("说"),
      grid: true,
      explain: "讠 opens back up into 言, and the right side is 兌.",
    });

    l.etym("請", {
      kind: "attested",
      meaning: "please",
      parts: { 言: "speech — the meaning", 青: "qīng — the sound" },
      story:
        "A clean sound-and-meaning pair: 言 because asking is done with words, 青 qīng for the sound — qīng, qǐng. " +
        "The same 青 gives the sound in 清 qīng “clear”, 情 qíng “feeling” and 晴 qíng “sunny”.",
    });
    l.etym("謝", {
      kind: "attested",
      meaning: "to thank",
      parts: { 言: "speech — the meaning", 射: "shè — the sound" },
      story:
        "言 for the meaning, 射 shè “to shoot” for the sound — shè, xiè. 射 began as an arrow on a bow, and a hand was added to draw it. " +
        "Later the bow and arrow were miswritten as 身 “body” and the hand became 寸, which is why 謝 seems to hide a body in the middle.",
    });
    l.pick("An arrow on a bow. Which character keeps this picture as its sound part?", bare("謝"), [bare("請"), bare("說"), bare("話")], {
      stem: oracle("射"),
      grid: true,
      explain: "射 shè “to shoot” lends its sound to 謝 xiè.",
    });

    l.build("請", "please; to ask — speech + the sound qīng", ["射", "兌", "舌"]);
    l.build("說", "to speak — speech + words leaving a mouth", ["青", "射", "舌"]);

    l.match(["說話", "請問", "謝謝", "電話"]);
    l.cloze("請問 ， 你 會 [說] 中文 嗎 ？", "Excuse me, can you speak Chinese?", ["話", "謝", "請"]);
    l.toEn("我 會 說 一點 中文 。", "I can speak a little Chinese.", ["Taiwanese", "slowly", "want"]);

    l.word("次", "一次 yí cì — once, one time.");
    l.listen("請 再 說 一 次 。", "Please say it one more time.", ["話", "問", "謝謝"]);
    l.toZh("請 說 慢 一點 。", "Please speak a little slower.", ["再", "話", "快"]);

    l.word("聽不懂", "聽 to listen + 不 not + 懂 to understand: you hear it, but it does not go in.");
    l.word("台語", "Taiwanese Hokkien — what you often hear at markets and from older people.");
    l.toZh("對不起 ， 我 聽不懂 台語 。", "Sorry, I don't understand Taiwanese.", ["說", "中文", "請"]);
  },
);
