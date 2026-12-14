// Generic multiple choice: a stem (text, a character with its reading, a big
// glyph or an ancient form) and 2–6 option faces. Radical, zhuyin, origin and
// simplified→traditional drills are all built from this.
import { useEffect, useState } from "react";
import type { PickFace } from "../../../../shared/schemas";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { playSfx } from "../../sfx";
import { useSettings } from "../../store";
import { GlyphView } from "../Glyph";
import { Instruction } from "./common";
import type { Props } from "./types";

/** Plain-text name of a face, for the "Answer: …" line. */
export function faceLabel(face: PickFace | undefined): string {
  if (!face) return "";
  const main = face.token?.t ?? (face.glyph?.form === "modern" ? face.glyph.c : undefined) ?? face.text;
  return [main, main && main !== face.text ? face.text : undefined, face.sub].filter(Boolean).join(" · ");
}

export function Face({ face, big = false }: { face: PickFace; big?: boolean }) {
  const phonetics = useSettings((s) => s.phonetics);
  return (
    <span className="inline-flex flex-col items-center gap-1 text-center">
      {face.glyph && <GlyphView glyph={face.glyph} size={big ? 132 : 64} highlight={face.highlight} />}
      {face.token && (
        <span className="inline-flex flex-col items-center">
          {!face.hideReading && (
            <Reading token={face.token} mode={phonetics} className={big ? "text-base" : "text-xs"} />
          )}
          <span className={`font-semibold leading-tight ${big ? "text-6xl" : "text-2xl"}`}>{face.token.t}</span>
        </span>
      )}
      {face.text && (
        <span className={big ? "text-3xl font-bold" : "text-lg font-semibold leading-snug"}>{face.text}</span>
      )}
      {face.sub && <span className={`text-muted ${big ? "text-base" : "text-xs"}`}>{face.sub}</span>}
    </span>
  );
}

export function Pick({ exercise, status, onWire }: Props<"pick">) {
  const [choice, setChoice] = useState<number | null>(null);
  const say = (pace: "normal" | "slow" = "normal") => {
    if (exercise.say) void speak(undefined, exercise.say, pace);
  };
  useEffect(() => {
    say();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice === exercise.answer,
        correctAnswer: faceLabel(exercise.options[exercise.answer]),
        detail: { given: choice },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);

  const grid = exercise.layout === "grid";
  const answered = status !== "active";
  return (
    <div>
      <Instruction>{exercise.prompt}</Instruction>
      {(exercise.stem || exercise.say) && (
        <div className="mb-7 flex items-center gap-4">
          {exercise.say && (
            <span className="inline-flex gap-2">
              <button
                aria-label="Play audio"
                onClick={() => say()}
                className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-5 py-3 text-2xl"
              >
                🔊
              </button>
              <button
                aria-label="Play slowly"
                onClick={() => say("slow")}
                className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-3 py-3 text-lg"
              >
                🐢
              </button>
            </span>
          )}
          {exercise.stem && <Face face={exercise.stem} big />}
        </div>
      )}
      <div className={grid ? "grid grid-cols-2 gap-2.5 sm:grid-cols-3" : "flex flex-col gap-2.5"}>
        {exercise.options.map((opt, i) => {
          const right = answered && i === exercise.answer;
          const wrongPick = answered && choice === i && i !== exercise.answer;
          return (
            <button
              key={i}
              disabled={answered}
              data-tile={i + 1}
              onClick={() => {
                setChoice(i);
                playSfx("tap");
              }}
              className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 ${grid ? "flex items-center justify-center" : "text-left"} ${
                right
                  ? "border-green bg-greensoft"
                  : wrongPick
                    ? "border-red bg-redsoft"
                    : choice === i
                      ? "border-blue bg-bluesoft"
                      : "border-line bg-panel"
              }`}
            >
              <Face face={opt} />
            </button>
          );
        })}
      </div>
      {answered && exercise.explain && (
        <p className="mt-5 max-w-prose text-base text-gold">{exercise.explain}</p>
      )}
    </div>
  );
}
