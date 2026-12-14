// Teaching card: where a character comes from. With `forms` (v2 cards) it
// shows the oldest attested form beside the character, then every form in
// between; cards written before that keep the plain layout.
import { useEffect } from "react";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { ROLE_COLOR, ROLE_NAME } from "../../roles";
import { useSettings } from "../../store";
import { earliestForm, EvolutionStrip, oldestNote } from "../Evolution";
import { AncientGlyph, FORM_NAME } from "../Glyph";
import { Instruction } from "./common";
import type { Props } from "./types";

const TYPE_LINE: Record<string, string> = {
  pictograph: "象形 · a picture of the thing",
  ideograph: "會意 · pictures combined into an idea",
  phonosemantic: "形聲 · one part for meaning, one for sound",
};

export function EtymCard({ exercise, onWire }: Props<"etym_card">) {
  const phonetics = useSettings((s) => s.phonetics);
  const { char, forms, simp } = exercise;
  const oldest = earliestForm(forms);
  const hasReading = !!(exercise.p || exercise.z);
  const say = () => void speak(undefined, char);
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    if (hasReading) say();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <Instruction>
        {(exercise.etymType && TYPE_LINE[exercise.etymType]) ?? (forms ? "Where this character comes from" : "Why this character looks the way it does")}
      </Instruction>

      <div className="mb-4 flex items-center gap-3">
        {oldest && (
          <>
            <figure className="flex shrink-0 flex-col items-center">
              <AncientGlyph c={char} form={oldest} size={116} />
              <figcaption className="mt-1 text-center text-xs leading-tight text-gold">
                {FORM_NAME[oldest].zh}
                <span className="block text-[10px] text-muted">{FORM_NAME[oldest].era}</span>
              </figcaption>
            </figure>
            <span className="pb-6 text-2xl text-muted" aria-hidden>
              →
            </span>
          </>
        )}
        <div className="flex min-w-0 flex-col items-center">
          <div className={`font-bold leading-none ${oldest ? "text-[5.5rem]" : "text-8xl"}`}>{char}</div>
          {hasReading && (
            <button
              type="button"
              onClick={say}
              aria-label="Play audio"
              className="mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-line bg-panel px-3 py-1 text-lg"
            >
              <Reading token={{ t: char, p: exercise.p, z: exercise.z }} mode={phonetics} stacked={false} />
              <span className="text-sm">🔊</span>
            </button>
          )}
        </div>
        <div className="min-w-0 flex-1 self-center pl-1">
          <div className="text-xl font-semibold leading-snug">{exercise.meaning}</div>
          {simp && simp !== char && (
            <div className="mt-1 text-sm text-muted">
              you know it as <span className="text-xl font-semibold text-ink">{simp}</span>
            </div>
          )}
        </div>
      </div>

      <p className="max-w-prose text-lg leading-relaxed">{exercise.story}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-muted">
        {exercise.storyKind === "attested" ? "historical etymology" : "mnemonic — not the historical origin"}
      </p>

      {exercise.components.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {exercise.components.map((c, i) => (
            <div key={i} className="rounded-xl border-2 border-line bg-panel px-3 py-2 text-center">
              <div className="text-3xl font-semibold leading-tight">{c.c}</div>
              <div className={`text-xs font-bold uppercase tracking-wide ${ROLE_COLOR[c.role]}`}>
                {ROLE_NAME[c.role]}
              </div>
              {c.gloss && <div className="max-w-[9rem] text-sm leading-tight text-muted">{c.gloss}</div>}
            </div>
          ))}
        </div>
      )}

      {forms && (
        <div className="mt-5 rounded-2xl border-2 border-line bg-panel2/40 px-2 py-3">
          {oldest ? (
            <EvolutionStrip c={char} forms={forms} simp={simp} size={64} note />
          ) : (
            <p className="text-center text-sm text-muted">{oldestNote(forms)}</p>
          )}
        </div>
      )}
    </div>
  );
}
