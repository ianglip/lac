import { lesson, simp } from "../lib/author";

export default lesson(
  {
    title: "影片、網路 — screens and tech",
    canDo: "Use Taiwan's words for video, internet, software, text message, mouse, printer and screen.",
    unit: 1,
  },
  (l) => {
    l.word("網路", "The internet — literally net + road. The mainland says 網絡.");
    l.word("影片", "Any video: a film clip, a YouTube video, a phone recording. The mainland says 視頻.");
    l.word("螢幕", "A screen: phone, TV or computer. The mainland says 屏幕.");
    l.pick("You know this word from the mainland. What does Taiwan say?", "網路", ["影片", "螢幕"], { stem: simp("网络"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "影片", ["網路", "螢幕"], { stem: simp("视频"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "螢幕", ["影片", "網路"], { stem: simp("屏幕"), grid: true });
    l.hear("這裡 有 網路 嗎 ？", "Is there internet here?", ["Is there a screen here?", "Do you have this video?", "Is this the internet?"]);

    l.word("軟體", "Software — literally soft body. The mainland says 軟件.");
    l.word("簡訊", "A text message (SMS). Friends in Taiwan mostly chat on LINE; 簡訊 is how your bank sends codes. The mainland says 短信.");
    l.word("滑鼠", "A computer mouse — literally a sliding mouse. The mainland says 鼠標.");
    l.word("印表機", "A printer. The mainland says 打印機.");
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "軟體", ["簡訊", "滑鼠", "影片"], { stem: simp("软件"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "簡訊", ["軟體", "網路", "印表機"], { stem: simp("短信"), grid: true });
    l.pick("Mainland word on top. Tap the word Taiwan uses.", "滑鼠", ["螢幕", "印表機", "軟體"], { stem: simp("鼠标"), grid: true });
    l.pick("You know this word from the mainland. What does Taiwan say?", "印表機", ["滑鼠", "螢幕", "簡訊"], { stem: simp("打印机"), grid: true });
    l.match(["網路", "影片", "螢幕", "軟體", "簡訊", "滑鼠"]);
    l.pick("Odd one out: which one can you not touch?", "網路", ["滑鼠", "印表機", "螢幕"], { grid: true });
    l.means("印表機", ["computer mouse", "screen", "software"]);
    l.listen("我 喜歡 看 影片 。", "I like watching videos.", ["網路", "簡訊"]);
    l.buildWord("印表機", "printer — the word Taiwan says", ["打", "電"]);
    l.toZh("這裡 有 網路 嗎 ？", "Is there internet here?", ["影片", "螢幕", "很"]);
  },
);
