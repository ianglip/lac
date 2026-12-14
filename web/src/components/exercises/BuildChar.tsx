// Assemble a character from component tiles (or a word from characters).
// Minimal rendering for now — the Build mode replaces this.
import { useEffect } from "react";
import { TileRow, useTiles } from "../Tiles";
import { Instruction } from "./common";
import type { Props } from "./types";

export function BuildChar({ exercise, status, onWire }: Props<"build_char">) {
  const tiles = useTiles(exercise.bank);
  const want = exercise.parts.map((p) => p.c).join("");
  useEffect(() => {
    const given = tiles.picked.map((i) => exercise.bank[i]!).join("");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: given === want,
        correctAnswer: `${exercise.target.t} = ${exercise.parts.map((p) => p.c).join(" + ")}`,
        detail: { given },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>{exercise.level === "word" ? "Build the word" : "Build the character"}</Instruction>
      <p className="mb-6 text-2xl font-semibold">{exercise.clue}</p>
      {status !== "active" && <p className="mb-4 text-6xl font-bold">{exercise.target.t}</p>}
      <TileRow state={tiles} disabled={status !== "active"} render={(c: string) => c} />
    </div>
  );
}
