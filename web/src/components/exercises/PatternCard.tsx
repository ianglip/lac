import { useEffect } from "react";
import { SentenceLine } from "../SentenceLine";
import { Instruction } from "./common";
import type { Props } from "./types";

export function PatternCard({ exercise, onWire }: Props<"pattern_card">) {
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>Pattern</Instruction>
      <h3 className="mb-3 text-2xl font-bold text-gold">{exercise.title}</h3>
      <p className="mb-6 max-w-prose text-lg leading-relaxed">{exercise.explanation}</p>
      <div className="flex flex-col gap-4">
        {exercise.examples.map((ex, i) => (
          <div key={i} className="rounded-xl border-2 border-line bg-panel px-4 py-3">
            <SentenceLine sentence={ex} size="text-2xl" />
            <div className="mt-1 text-sm text-muted">{ex.en}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
