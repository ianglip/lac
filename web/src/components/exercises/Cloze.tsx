import { useEffect, useState } from "react";
import type { Sentence } from "../../../../shared/schemas";
import { Reading } from "../../reading";
import { playSfx } from "../../sfx";
import { useSettings } from "../../store";
import { SentenceLine } from "../SentenceLine";
import { Instruction, TileFace } from "./common";
import type { Props } from "./types";

export function Cloze({ exercise, status, onWire }: Props<"cloze">) {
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
  const blanked: Sentence = {
    ...exercise.sentence,
    tokens: exercise.sentence.tokens.map((t, i) =>
      i === exercise.blankIndex
        ? { t: choice !== null ? exercise.options[choice]!.t : "＿＿" }
        : t,
    ),
  };
  return (
    <div>
      <Instruction>Fill in the blank</Instruction>
      <div className="mb-2 text-sm text-muted">{exercise.sentence.en}</div>
      <div className="mb-7">
        <SentenceLine sentence={blanked} showAudio={false} />
      </div>
      <div className="flex flex-wrap gap-2">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-2.5 text-xl font-semibold ${
              choice === i ? "fx-tap border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            <TileFace token={opt} />
            {phonetics !== "off" && (
              <span className="ml-2 text-sm">
                <Reading token={opt} mode={phonetics} />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
