// Assemble a character from component tiles (媽 = 女 + 馬), or a word from
// character tiles (電 + 腦). Tiles go into slots; once checked, every part is
// shown with the job it does (meaning / sound / picture), its gloss and its
// reading. A character's parts may be placed in any order; a word's may not.
import { useEffect, useState } from "react";
import type { Token } from "../../../../shared/schemas";
import { api } from "../../api";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { ROLE_COLOR, ROLE_NAME } from "../../roles";
import { playSfx } from "../../sfx";
import { useSettings } from "../../store";
import { Instruction } from "./common";
import type { Props } from "./types";

const sameTiles = (a: string[], b: string[]): boolean => [...a].sort().join("|") === [...b].sort().join("|");

export function BuildChar({ exercise, status, onWire }: Props<"build_char">) {
  const phonetics = useSettings((s) => s.phonetics);
  const { target, parts, bank } = exercise;
  const word = exercise.level === "word";
  const want = parts.map((p) => p.c);
  const [picked, setPicked] = useState<number[]>([]); // indices into bank, in slot order
  const [readings, setReadings] = useState<Record<string, Token>>({});
  const active = status === "active";
  const given = picked.map((i) => bank[i]!);

  useEffect(() => {
    void speak(undefined, target.t);
    // The exercise's parts carry no reading; fetch them so the reveal can show how each part is said.
    let alive = true;
    api<{ parts: Record<string, Token> }>(`/api/build/parts?c=${encodeURIComponent(want.join(""))}`)
      .then((r) => alive && setReadings(r.parts))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);

  useEffect(() => {
    onWire({
      ready: picked.length === want.length,
      grade: () => ({
        correct: word ? given.join("") === want.join("") : sameTiles(given, want),
        correctAnswer: word ? target.t : `${target.t} = ${want.join(" + ")}`,
        detail: { given: given.join("") },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  // Backspace takes the last tile back (number keys place tiles, via the player).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace") return;
      e.preventDefault();
      setPicked((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const place = (i: number) => {
    if (!active || picked.includes(i) || picked.length >= want.length) return;
    setPicked((p) => [...p, i]);
    playSfx("tap");
  };
  const takeBack = (pos: number) => {
    if (!active) return;
    setPicked((p) => p.filter((_, idx) => idx !== pos));
    playSfx("tap");
  };

  const slotOk = (pos: number): boolean => (word ? given[pos] === want[pos] : want.includes(given[pos] ?? ""));
  const size = word ? "h-16 w-16 text-4xl" : "h-14 w-14 text-3xl sm:h-16 sm:w-16 sm:text-4xl";

  return (
    <div>
      <Instruction>{word ? "Build the word" : "Build the character"}</Instruction>

      <div className="mb-6 flex items-start gap-3">
        <button
          aria-label="Play audio"
          onClick={() => void speak(undefined, target.t)}
          className="btn3d shrink-0 rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-4 py-2.5 text-xl"
        >
          🔊
        </button>
        <div className="min-w-0">
          <p className="text-2xl font-semibold leading-snug">{exercise.clue}</p>
          <Reading token={target} mode={phonetics} className="text-lg" />
        </div>
      </div>

      {/* slots: 女 + 馬 = 媽 */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {want.map((_, pos) => {
          const c = given[pos];
          const tone = active
            ? c
              ? "fx-tile-in border-blue bg-bluesoft"
              : "border-dashed border-line bg-transparent"
            : c && slotOk(pos)
              ? "border-green bg-greensoft"
              : "border-red bg-redsoft";
          return (
            <div key={pos} className="flex items-center gap-2">
              {pos > 0 && !word && <span className="text-xl text-muted">+</span>}
              <button
                disabled={!active || !c}
                onClick={() => takeBack(pos)}
                aria-label={c ? `Remove ${c}` : `Empty slot ${pos + 1}`}
                className={`flex items-center justify-center rounded-xl border-2 font-semibold ${size} ${tone}`}
              >
                {c ?? ""}
              </button>
            </div>
          );
        })}
        {!word && (
          <>
            <span className="text-xl text-muted">=</span>
            <div
              className={`flex items-center justify-center rounded-xl border-2 font-bold ${size} ${
                active ? "border-line bg-panel text-muted" : status === "correct" ? "fx-pop border-green text-green" : "fx-pop border-gold text-gold"
              }`}
            >
              {active ? "?" : target.t}
            </div>
          </>
        )}
      </div>

      {active ? (
        <div className="flex flex-wrap gap-2.5">
          {bank.map((c, i) => {
            const used = picked.includes(i);
            return (
              <button
                key={i}
                disabled={used || picked.length >= want.length}
                onClick={() => place(i)}
                data-tile={i + 1}
                className={`btn3d flex items-center justify-center rounded-xl border-2 border-b-4 border-line font-semibold ${size} ${
                  used ? "bg-bg text-bg" : "bg-panel"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rise">
          {word && (
            <div className="mb-4 flex items-end gap-4">
              <span className="text-5xl font-bold leading-none">{target.t}</span>
              {target.g && <span className="pb-1 text-muted">{target.g}</span>}
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            {parts.map((p, i) => {
              const r = readings[p.c];
              return (
                <button
                  key={i}
                  onClick={() => void speak(undefined, p.c)}
                  className="min-w-20 max-w-40 rounded-xl border-2 border-line bg-panel px-3 py-2 text-center"
                >
                  <div className="text-3xl font-semibold leading-tight">{p.c}</div>
                  {p.role && (
                    <div className={`text-xs font-bold uppercase tracking-wide ${ROLE_COLOR[p.role]}`}>{ROLE_NAME[p.role]}</div>
                  )}
                  {r && (
                    <div className="text-sm">
                      <Reading token={r} mode={phonetics} stacked={false} />
                    </div>
                  )}
                  {(p.gloss ?? r?.g) && <div className="text-xs leading-snug text-muted">{p.gloss ?? r?.g}</div>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
