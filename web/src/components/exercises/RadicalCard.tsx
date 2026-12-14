// Teaching card for one radical. Minimal rendering for now — the Radicals mode
// replaces this with the full card (origin strip, highlighted examples).
import { useEffect } from "react";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import { RadicalChar } from "../Glyph";
import { Instruction } from "./common";
import type { Props } from "./types";

export function RadicalCard({ exercise, onWire }: Props<"radical_card">) {
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>Radical {exercise.n}</Instruction>
      <div className="mb-5 flex items-end gap-5">
        <div className="text-8xl font-bold leading-none">{exercise.radical}</div>
        {exercise.variants.length > 0 && (
          <div className="pb-1 text-4xl text-muted">{exercise.variants.join(" ")}</div>
        )}
        <div className="pb-2">
          <Reading token={{ t: exercise.radical, p: exercise.p, z: exercise.z }} mode={phonetics} className="text-lg" />
          <div className="text-xl">{exercise.meaning}</div>
        </div>
      </div>
      {exercise.note && <p className="mb-5 max-w-prose text-lg leading-relaxed">{exercise.note}</p>}
      <div className="flex flex-wrap gap-3">
        {exercise.examples.map((ex, i) => (
          <div key={i} className="rounded-xl border-2 border-line bg-panel px-3 py-2 text-center">
            <RadicalChar c={ex.char.t} size={72} />
            <div className="text-sm">
              <Reading token={ex.char} mode={phonetics} />
            </div>
            {ex.char.g && <div className="text-xs text-muted">{ex.char.g}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
