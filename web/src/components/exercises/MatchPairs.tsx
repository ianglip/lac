import { useEffect, useRef, useState } from "react";
import { playSfx } from "../../sfx";
import { Instruction, shuffleSeeded, TileFace } from "./common";
import type { Props } from "./types";

export function MatchPairs({ exercise, onWire }: Props<"match_pairs">) {
  const [leftPick, setLeftPick] = useState<number | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [misses, setMisses] = useState(0);
  const [shakeIdx, setShakeIdx] = useState<number | null>(null);
  const rightOrder = useRef<number[]>(shuffleSeeded([...exercise.pairs.keys()], exercise.id));
  useEffect(() => {
    onWire({
      ready: done.size === exercise.pairs.length,
      grade: () => ({ correct: true, detail: { misses } }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, misses]);

  function pickRight(pairIdx: number) {
    if (leftPick === null || done.has(pairIdx)) return;
    if (pairIdx === leftPick) {
      const next = new Set(done);
      next.add(pairIdx);
      setDone(next);
      setLeftPick(null);
      playSfx("tap");
    } else {
      setMisses((m) => m + 1);
      setShakeIdx(pairIdx);
      setTimeout(() => setShakeIdx(null), 500);
    }
  }

  const btn = "btn3d w-full rounded-xl border-2 border-b-4 px-3 py-2.5 text-lg font-semibold text-left";
  return (
    <div>
      <Instruction>Match the pairs</Instruction>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-2.5">
          {exercise.pairs.map((p, i) => (
            <button
              key={i}
              disabled={done.has(i)}
              onClick={() => {
                setLeftPick(leftPick === i ? null : i);
                playSfx("tap");
              }}
              className={`${btn} ${
                done.has(i)
                  ? "fx-pop border-greensoft bg-greensoft text-muted"
                  : leftPick === i
                    ? "border-blue bg-bluesoft"
                    : "border-line bg-panel"
              }`}
            >
              <TileFace token={p.zh} />
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {rightOrder.current.map((pairIdx) => (
            <button
              key={pairIdx}
              disabled={done.has(pairIdx)}
              onClick={() => pickRight(pairIdx)}
              className={`${btn} ${shakeIdx === pairIdx ? "shake border-red" : ""} ${
                done.has(pairIdx) ? "fx-pop border-greensoft bg-greensoft text-muted" : "border-line bg-panel"
              }`}
            >
              {exercise.pairs[pairIdx]!.en}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
