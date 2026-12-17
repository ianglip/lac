import { useEffect, useState } from "react";
import { speak } from "../../audio";
import { playSfx } from "../../sfx";
import { TokenHint } from "../SentenceLine";
import { Instruction } from "./common";
import type { Props } from "./types";

export function ChoiceGloss({ exercise, status, onWire }: Props<"choice_gloss">) {
  const [choice, setChoice] = useState<number | null>(null);
  useEffect(() => {
    void speak(exercise.audio, exercise.word.t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice] === exercise.answer,
        correctAnswer: exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice] : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>What does this mean?</Instruction>
      <div className="mb-7 flex items-center gap-4">
        <button
          aria-label="Play audio"
          onClick={() => void speak(exercise.audio, exercise.word.t)}
          className="btn3d rounded-xl border-b-4 border-b-blue-900/70 bg-bluesoft px-3 py-2 text-lg"
        >
          🔊
        </button>
        <TokenHint token={{ ...exercise.word, g: undefined }} size="text-5xl" />
      </div>
      <div className="flex flex-col gap-2.5">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 text-left text-lg font-semibold ${
              choice === i ? "fx-tap border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
