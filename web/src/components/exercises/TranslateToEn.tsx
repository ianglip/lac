import { useEffect } from "react";
import { SentenceLine } from "../SentenceLine";
import { TileRow, useTiles } from "../Tiles";
import { Instruction } from "./common";
import type { Props } from "./types";

export function TranslateToEn({ exercise, status, onWire }: Props<"translate_to_en">) {
  const tiles = useTiles(exercise.bank);
  useEffect(() => {
    const given = tiles.picked.map((i) => exercise.bank[i]!).join(" ");
    const want = exercise.answer.join(" ");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: given.toLowerCase() === want.toLowerCase(),
        correctAnswer: want,
        detail: { given },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Translate into English</Instruction>
      <div className="mb-6">
        <SentenceLine sentence={exercise.sentence} autoplay />
      </div>
      <TileRow state={tiles} disabled={status !== "active"} render={(w: string) => w} />
    </div>
  );
}
