// Stroke-writing exercise and reusable character guide, powered by hanzi-writer
// with stroke data served (and R2-cached) by /api/hanzi/:char.
import { useEffect, useRef, useState } from "react";
import type { Exercise } from "../../../shared/schemas";
import { Reading } from "../reading";
import { useSettings } from "../store";
import type { Wire } from "./exercises/types";

/** Writer size that fills the wrapper width up to a sensible cap. */
function fitSize(wrapper: HTMLElement | null, max: number, min = 180): number {
  const available = wrapper?.clientWidth ?? max;
  return Math.max(min, Math.min(max, Math.floor(available)));
}

type HanziWriterInstance = {
  quiz: (opts: {
    leniency?: number;
    showHintAfterMisses?: number;
    onMistake?: () => void;
    onComplete?: (summary: { totalMistakes: number }) => void;
  }) => void;
  cancelQuiz: () => void;
  animateCharacter: (opts?: { onComplete?: () => void }) => void;
  showCharacter: () => void;
  hideCharacter: () => void;
};

const dataLoader = (ch: string, onLoad: (d: unknown) => void, onError?: (e?: unknown) => void) => {
  fetch(`/api/hanzi/${encodeURIComponent(ch)}`)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .then(onLoad)
    .catch((e) => onError?.(e));
};

async function createWriter(
  el: HTMLElement,
  ch: string,
  size: number,
  onLoadError: () => void,
): Promise<HanziWriterInstance> {
  const HanziWriter = (await import("hanzi-writer")).default;
  el.innerHTML = "";
  return HanziWriter.create(el, ch, {
    width: size,
    height: size,
    padding: Math.round(size * 0.05),
    showCharacter: false,
    showOutline: true,
    strokeColor: "#f2f7f5",
    outlineColor: "#2c3f49",
    drawingColor: "#71c518",
    highlightColor: "#f5b52e",
    drawingWidth: 10,
    charDataLoader: ((c: string, onLoad: (d: unknown) => void, onErr?: () => void) =>
      dataLoader(c, onLoad, () => {
        onLoadError();
        onErr?.();
      })) as never,
  }) as unknown as HanziWriterInstance;
}

export function WriteChar({
  exercise,
  status,
  onWire,
}: {
  exercise: Extract<Exercise, { type: "write_char" }>;
  status: "active" | "correct" | "wrong";
  onWire: (w: Wire) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const writer = useRef<HanziWriterInstance | null>(null);
  const mistakes = useRef(0);
  const [finished, setFinished] = useState(false);
  const [noData, setNoData] = useState(false);
  const phonetics = useSettings((s) => s.phonetics);

  useEffect(() => {
    onWire({
      ready: finished || noData,
      grade: () => ({
        correct: noData ? true : mistakes.current <= 3,
        correctAnswer: exercise.char,
        detail: { mistakes: mistakes.current, noData },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, noData]);

  function startQuiz() {
    mistakes.current = 0;
    setFinished(false);
    writer.current?.quiz({
      leniency: 1.3,
      showHintAfterMisses: 2,
      onMistake: () => {
        mistakes.current++;
      },
      onComplete: () => setFinished(true),
    });
  }

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!box.current) return;
      const size = fitSize(box.current.parentElement, 340);
      const w = await createWriter(box.current, exercise.char, size, () => setNoData(true));
      if (!alive) return;
      writer.current = w;
      startQuiz();
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);

  const token = { t: exercise.char, p: exercise.p, z: exercise.z, g: exercise.gloss };
  return (
    <div>
      <h2 className="mb-5 text-lg font-bold text-muted">Write it — stroke by stroke</h2>
      <div className="mb-4 flex items-center gap-4">
        <Reading token={token} mode={phonetics === "off" ? "pinyin" : phonetics} className="text-lg" />
        {exercise.gloss && <span className="text-muted">{exercise.gloss}</span>}
      </div>
      {noData ? (
        <p className="rounded-xl border-2 border-line bg-panel px-4 py-3 text-muted">
          No stroke data for {exercise.char} — continuing.
        </p>
      ) : (
        <div className="w-full">
          <div ref={box} className="inline-block rounded-2xl border-2 border-line bg-panel" />
          <div className="mt-3 flex gap-2">
            <button
              disabled={status !== "active"}
              onClick={() =>
                writer.current?.animateCharacter({
                  onComplete: () => {
                    writer.current?.hideCharacter();
                    startQuiz();
                  },
                })
              }
              className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-3.5 py-2 text-sm font-bold"
            >
              ▶ Watch
            </button>
            <button
              disabled={status !== "active"}
              onClick={startQuiz}
              className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-3.5 py-2 text-sm font-bold"
            >
              ↺ Restart
            </button>
            {finished && <span className="self-center text-sm font-bold text-green">Done ✓</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Guide card used by the Hanzi screen: animation + on-demand practice. */
export function CharGuide({ char, size = 240 }: { char: string; size?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const writer = useRef<HanziWriterInstance | null>(null);
  const [noData, setNoData] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!box.current) return;
      const w = await createWriter(
        box.current,
        char,
        fitSize(box.current.parentElement?.parentElement ?? null, size),
        () => setNoData(true),
      );
      if (!alive) return;
      writer.current = w;
      w.animateCharacter();
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [char]);

  if (noData) {
    return (
      <div className="flex h-40 items-center justify-center text-muted">
        No stroke data for {char}
      </div>
    );
  }
  return (
    <div>
      <div ref={box} className="inline-block rounded-2xl border-2 border-line bg-panel" />
      <div className="mt-2 flex gap-2">
        <button
          onClick={() => {
            writer.current?.hideCharacter();
            writer.current?.animateCharacter();
          }}
          className="btn3d rounded-lg border-2 border-b-4 border-line bg-panel px-3 py-1.5 text-xs font-bold"
        >
          ▶ Replay
        </button>
        <button
          onClick={() => {
            writer.current?.cancelQuiz();
            writer.current?.hideCharacter();
            writer.current?.quiz({ leniency: 1.3, showHintAfterMisses: 2 });
          }}
          className="btn3d rounded-lg border-2 border-b-4 border-line bg-panel px-3 py-1.5 text-xs font-bold"
        >
          ✍ Trace it
        </button>
      </div>
    </div>
  );
}
