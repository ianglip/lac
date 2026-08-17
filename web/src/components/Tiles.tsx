// Word-bank tile assembly, shared by translate/listen exercises.
// Generic over tile payloads (Chinese tokens or English words).
import { useMemo, useState } from "react";
import { playSfx } from "../sfx";

export type TileState<T> = {
  picked: number[]; // indices into tiles, in chosen order
  tiles: T[];
  pick: (i: number) => void;
  unpick: (posInPicked: number) => void;
  popLast: () => void;
  reset: () => void;
};

export function useTiles<T>(tiles: T[]): TileState<T> {
  const [picked, setPicked] = useState<number[]>([]);
  return useMemo(
    () => ({
      picked,
      tiles,
      pick: (i) => {
        setPicked((p) => (p.includes(i) ? p : [...p, i]));
        playSfx("tap");
      },
      unpick: (pos) => {
        setPicked((p) => p.filter((_, idx) => idx !== pos));
        playSfx("tap");
      },
      popLast: () => setPicked((p) => p.slice(0, -1)),
      reset: () => setPicked([]),
    }),
    [picked, tiles],
  );
}

export function TileRow<T>({
  state,
  render,
  disabled,
}: {
  state: TileState<T>;
  render: (t: T) => React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <div>
      {/* answer strip */}
      <div className="mb-6 flex min-h-14 flex-wrap items-start gap-2 border-b-2 border-line pb-3">
        {state.picked.map((tileIdx, pos) => (
          <button
            key={`${tileIdx}-${pos}`}
            disabled={disabled}
            onClick={() => state.unpick(pos)}
            className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel2 px-3 py-2 text-xl font-semibold"
          >
            {render(state.tiles[tileIdx]!)}
          </button>
        ))}
      </div>
      {/* bank */}
      <div className="flex flex-wrap gap-2">
        {state.tiles.map((t, i) => {
          const used = state.picked.includes(i);
          return (
            <button
              key={i}
              disabled={disabled || used}
              onClick={() => state.pick(i)}
              data-tile={i + 1}
              className={`btn3d rounded-xl border-2 border-b-4 border-line px-3 py-2 text-xl font-semibold ${
                used ? "bg-bg text-bg" : "bg-panel"
              }`}
            >
              {render(t)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
