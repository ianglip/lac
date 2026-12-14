import { useEffect, useState } from "react";
import { speak } from "../../audio";
import { playSfx } from "../../sfx";
import { Instruction } from "./common";
import type { Props } from "./types";

export function ListenChoice({ exercise, status, onWire }: Props<"listen_choice">) {
  const [choice, setChoice] = useState<number | null>(null);
  const say = (pace: "normal" | "slow") =>
    void speak(pace === "slow" ? exercise.audioSlow : exercise.audio, exercise.text, pace);
  useEffect(() => {
    say("normal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice] === exercise.answer,
        correctAnswer: exercise.reveal ?? exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice] : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>{exercise.prompt}</Instruction>
      <div className="mb-7 flex items-center gap-3">
        <button
          aria-label="Play audio"
          onClick={() => say("normal")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-6 py-4 text-2xl"
        >
          🔊
        </button>
        <button
          aria-label="Play slowly"
          onClick={() => say("slow")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-4 py-4 text-lg"
        >
          🐢
        </button>
        {status !== "active" && (
          <span className="ml-1 text-2xl font-bold">{exercise.reveal ?? exercise.text}</span>
        )}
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
              choice === i ? "border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
