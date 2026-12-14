import { useEffect } from "react";
import { ROLE_COLOR, ROLE_NAME } from "../../roles";
import { Instruction } from "./common";
import type { Props } from "./types";

export function EtymCard({ exercise, onWire }: Props<"etym_card">) {
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>Why this character looks the way it does</Instruction>
      <div className="mb-5 flex items-end gap-5">
        <div className="text-8xl font-bold">{exercise.char}</div>
        <div className="pb-2 text-lg text-muted">{exercise.meaning}</div>
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        {exercise.components.map((c, i) => (
          <div key={i} className="rounded-xl border-2 border-line bg-panel px-4 py-3 text-center">
            <div className="text-3xl font-semibold">{c.c}</div>
            <div className={`text-xs font-bold uppercase tracking-wide ${ROLE_COLOR[c.role]}`}>
              {ROLE_NAME[c.role]}
            </div>
            <div className="text-sm text-muted">{c.gloss}</div>
          </div>
        ))}
      </div>
      <p className="max-w-prose text-lg leading-relaxed">{exercise.story}</p>
      <p className="mt-2 text-xs uppercase tracking-wide text-muted">
        {exercise.storyKind === "attested" ? "historical etymology" : "mnemonic — not the historical origin"}
      </p>
    </div>
  );
}
