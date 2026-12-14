import { useEffect } from "react";
import type { Token } from "../../../../shared/schemas";
import { SpeakerButton } from "../SentenceLine";
import { TileRow, useTiles } from "../Tiles";
import { Instruction, sentenceText, TileFace } from "./common";
import type { Props } from "./types";

export function ListenTiles({ exercise, status, onWire }: Props<"listen_tiles">) {
  const tiles = useTiles(exercise.bank);
  const answer = sentenceText(exercise.sentence);
  useEffect(() => {
    const picked = tiles.picked.map((i) => exercise.bank[i]!.t).join("");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: picked === answer,
        correctAnswer: `${answer} — ${exercise.sentence.en}`,
        detail: { given: picked },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Type what you hear</Instruction>
      <div className="mb-6">
        <SpeakerButton sentence={exercise.sentence} autoplay />
      </div>
      <TileRow state={tiles} disabled={status !== "active"} render={(t: Token) => <TileFace token={t} />} />
    </div>
  );
}
