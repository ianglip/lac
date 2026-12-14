// Type the zhuyin for what is shown or heard, on the Taiwan (大千) keyboard —
// on screen for touch, and the same keys on a physical keyboard. Symbols go
// initial → medial → final, a tone key ends the syllable (space = first tone),
// and the check marks each syllable on its own.
//
// What `word.t` holds decides the prompt: a Chinese word is dictation (it is
// spoken, its reading stays hidden); pinyin is a spell-it drill; a bare zhuyin
// symbol is a find-the-key drill.
import { useEffect, useMemo, useState } from "react";
import {
  bufferBackspace,
  bufferInput,
  bufferText,
  checkZhuyin,
  draftEmpty,
  emptyBuffer,
  parseZhuyinSyllable,
  splitZhuyin,
  TONE_MARK,
  zhuyinSymbol,
} from "../../../../shared/zhuyin";
import { speak } from "../../audio";
import { ZhuyinKeyboard, ZhuyinSlots } from "../../modes/zhuyin/Keyboard";
import { Reading } from "../../reading";
import { playSfx } from "../../sfx";
import { Instruction } from "./common";
import type { Props } from "./types";

const HAN = /^[㐀-鿿]+$/;
const HINT_KEY = "lac.zhuyin.pinyinHint";

/** The pinyin hint stays the way it was last left, across exercises and sessions. */
function useStickyHint(): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(HINT_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setOn((v) => {
      try {
        localStorage.setItem(HINT_KEY, v ? "0" : "1");
      } catch {
        // private mode: the hint just doesn't stick
      }
      return !v;
    });
  return [on, toggle];
}

export function ZhuyinType({ exercise, status, onWire }: Props<"zhuyin_type">) {
  const { word, answer } = exercise;
  const target = useMemo(() => splitZhuyin(answer), [answer]);
  const [buffer, setBuffer] = useState(emptyBuffer);
  const [hint, toggleHint] = useStickyHint();
  const active = status === "active";
  const chinese = HAN.test(word.t);
  const symbol = !!zhuyinSymbol(word.t);
  const audible = chinese && (exercise.say || !exercise.showWord);
  const chars = [...word.t];
  const perSyllable = exercise.showWord && chinese && chars.length === target.length;

  const say = (pace: "normal" | "slow" = "normal") => void speak(undefined, word.t, pace);
  useEffect(() => {
    if (audible) say();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);

  useEffect(() => {
    onWire({
      ready: bufferText(buffer) !== "",
      grade: () => {
        const given = bufferText(buffer);
        return { correct: checkZhuyin(given, answer).correct, correctAnswer: answer, detail: { given, hint } };
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffer]);

  const result = active ? null : checkZhuyin(bufferText(buffer), answer).syllables;
  // After a miss, light up the keys of the right answer.
  const keys =
    status !== "wrong"
      ? undefined
      : symbol
        ? [word.t]
        : target.flatMap((syl) => {
          const p = parseZhuyinSyllable(syl);
            return p ? [p.initial, p.medial, p.final, TONE_MARK[p.tone]].filter((s, i) => s || i === 3) : [];
          });

  const type = (input: string) => {
    setBuffer((b) => bufferInput(b, input, target.length));
    playSfx("tap");
  };

  return (
    <div>
      <Instruction>
        {!exercise.showWord ? "Type what you hear" : symbol ? "Find it on the keyboard" : "Type it in zhuyin"}
      </Instruction>

      <div className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
        {exercise.showWord && !perSyllable && (
          // One line as tall as a slot, so the prompt sits level with what is typed.
          <div className={`font-bold leading-[3rem] ${chinese || symbol ? "text-6xl" : "text-5xl"}`}>{word.t}</div>
        )}
        <ZhuyinSlots count={target.length} buffer={buffer} heads={perSyllable ? chars : undefined} result={result} />
      </div>

      <div className="mb-4 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
        {audible && (
          <span className="inline-flex gap-1.5">
            <button
              aria-label="Play audio"
              onClick={() => say()}
              className="btn3d rounded-xl border-b-4 border-b-blue-900/70 bg-bluesoft px-3 py-1.5 text-lg"
            >
              🔊
            </button>
            <button
              aria-label="Play slowly"
              onClick={() => say("slow")}
              className="btn3d rounded-xl border-b-4 border-b-blue-900/70 bg-bluesoft px-2.5 py-1.5"
            >
              🐢
            </button>
          </span>
        )}
        {exercise.showWord && word.g && <span className="text-muted">{word.g}</span>}
        {word.p && (hint || !active) && (
          <Reading token={{ t: word.t, p: word.p }} mode="pinyin" className="text-lg font-semibold" />
        )}
        {word.p && active && (
          <button
            onClick={toggleHint}
            aria-pressed={hint}
            title="Show the pinyin while you type"
            className={`ml-auto rounded-lg border-2 px-2 py-0.5 text-xs font-bold ${
              hint ? "border-blue text-blue" : "border-line text-muted"
            }`}
          >
            pīnyīn hint
          </button>
        )}
      </div>

      <ZhuyinKeyboard
        onInput={type}
        onBackspace={() => setBuffer(bufferBackspace)}
        disabled={!active}
        // Space types first tone while a syllable is open, and is swallowed until
        // every syllable is in — so a habitual space never submits half a word.
        spaceTypes={!draftEmpty(buffer.cur) || buffer.done.length < target.length}
        highlight={keys}
      />
    </div>
  );
}
