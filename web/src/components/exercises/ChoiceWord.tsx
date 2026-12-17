import { useEffect, useState } from "react";
import { Reading } from "../../reading";
import { playSfx } from "../../sfx";
import { useSettings } from "../../store";
import { Instruction } from "./common";
import type { Props } from "./types";

export function ChoiceWord({ exercise, status, onWire }: Props<"choice_word">) {
  const [choice, setChoice] = useState<number | null>(null);
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice]!.t === exercise.answer,
        correctAnswer: exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice]!.t : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>Which word means…</Instruction>
      <p className="mb-7 text-3xl font-bold">“{exercise.gloss}”</p>
      <div className="flex flex-wrap gap-2.5">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 text-2xl font-semibold ${
              choice === i ? "fx-tap border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            <span className="inline-flex flex-col items-center">
              {phonetics !== "off" && <Reading token={opt} mode={phonetics} className="text-xs" />}
              {opt.t}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
