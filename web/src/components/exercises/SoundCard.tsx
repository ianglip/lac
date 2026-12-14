import { useEffect } from "react";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { soleTone, toneColor } from "../../tones";
import { Instruction } from "./common";
import type { Props } from "./types";

/** Teach-before-test: how the word sounds, before anything drills it. */
export function SoundCard({ exercise, onWire }: Props<"sound_card">) {
  const { word, chars, note } = exercise;
  const tone = soleTone(word.p);
  const say = (pace: "normal" | "slow") =>
    void speak(pace === "slow" ? exercise.audioSlow : exercise.audio, word.t, pace);
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    say("normal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>New sound — listen, then say it out loud</Instruction>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="text-7xl font-bold leading-none">{word.t}</div>
        <div>
          {word.p && (
            <div className="text-4xl font-bold leading-tight">
              <Reading token={word} mode="pinyin" />
            </div>
          )}
          {word.z && (
            <div className="mt-1 text-xl">
              <Reading token={word} mode="zhuyin" stacked={false} />
            </div>
          )}
        </div>
      </div>

      {tone && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl border-2 border-line bg-panel px-3 py-1.5">
          <span className="text-2xl font-bold" style={{ color: toneColor(tone.n) }}>
            {tone.mark}
          </span>
          <span className="font-bold" style={{ color: toneColor(tone.n) }}>
            {tone.name}
          </span>
          <span className="text-sm text-muted">{tone.shape}</span>
        </div>
      )}

      {word.g && <p className="mt-4 text-2xl">{word.g}</p>}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          onClick={() => say("normal")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-5 py-3 text-lg font-bold"
        >
          🔊 Play
        </button>
        <button
          onClick={() => say("slow")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-4 py-3"
        >
          🐢 Slow
        </button>
      </div>

      {chars.length > 1 && (
        <div className="mt-6">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">
            character by character
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {chars.map((c, i) => (
              <div key={i} className="rounded-xl border-2 border-line bg-panel px-3.5 py-2 text-center">
                <div className="text-3xl font-semibold">{c.t}</div>
                <div className="text-sm">
                  <Reading token={c} mode="pinyin" />
                </div>
                {c.z && (
                  <div className="text-xs">
                    <Reading token={c} mode="zhuyin" stacked={false} />
                  </div>
                )}
                {c.g && <div className="mt-0.5 text-xs text-muted">{c.g}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {note && <p className="mt-5 max-w-prose text-sm text-gold">{note}</p>}
    </div>
  );
}
