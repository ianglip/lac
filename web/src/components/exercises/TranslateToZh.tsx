import { useEffect } from "react";
import { isAccepted } from "../../../../shared/answers";
import type { Token } from "../../../../shared/schemas";
import { TileRow, useTiles } from "../Tiles";
import { Instruction, sentenceText, TileFace } from "./common";
import type { Props } from "./types";

export function TranslateToZh({ exercise, status, onWire }: Props<"translate_to_zh">) {
  const tiles = useTiles(exercise.bank);
  const answer = sentenceText(exercise.sentence);
  useEffect(() => {
    const picked = tiles.picked.map((i) => exercise.bank[i]!.t).join("");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: isAccepted(picked, answer, exercise.accept),
        correctAnswer: answer,
        detail: { given: picked },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Translate into Chinese</Instruction>
      <p className="mb-6 text-2xl font-semibold">{exercise.sentence.en}</p>
      <TileRow state={tiles} disabled={status !== "active"} render={(t: Token) => <TileFace token={t} />} />
    </div>
  );
}
