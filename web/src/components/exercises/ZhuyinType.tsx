// Type the zhuyin for a word. Minimal rendering for now (a plain text field) —
// the Zhuyin mode replaces this with the Taiwan-layout on-screen keyboard.
import { useEffect, useState } from "react";
import { speak } from "../../audio";
import { Instruction } from "./common";
import type { Props } from "./types";

const squash = (s: string) => s.replace(/\s+/g, "");

export function ZhuyinType({ exercise, status, onWire }: Props<"zhuyin_type">) {
  const [value, setValue] = useState("");
  useEffect(() => {
    if (exercise.say) void speak(undefined, exercise.word.t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: value.trim().length > 0,
      grade: () => ({
        correct: squash(value) === squash(exercise.answer),
        correctAnswer: exercise.answer,
        detail: { given: value },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div>
      <Instruction>Type it in zhuyin</Instruction>
      {exercise.showWord && <p className="mb-6 text-6xl font-bold">{exercise.word.t}</p>}
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={status !== "active"}
        placeholder="ㄅㄆㄇ…"
        className="w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-2xl outline-none focus:border-green"
      />
    </div>
  );
}
