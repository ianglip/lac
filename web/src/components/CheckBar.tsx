// Bottom action bar + feedback sheet. Active state is a 1×3 row:
// [Check] [Idk] [Delete]. After checking it collapses to Continue, and the
// lantern pops up over the sheet's edge to cheer or commiserate.
import { Flame, Lantern } from "../fx/Lantern";
import { Burst } from "../fx/motion";

const PRAISE = ["Nice!", "Correct!", "That's it!", "Got it!"];
/** Runs of right answers worth calling out. */
const isRun = (combo: number): boolean => combo === 3 || (combo >= 5 && combo % 5 === 0);

export function CheckBar({
  status,
  ready,
  card,
  correctAnswer,
  combo = 0,
  turn = 0,
  onCheck,
  onContinue,
  onIdk,
  onDelete,
}: {
  status: "active" | "correct" | "wrong";
  ready: boolean;
  card: boolean;
  correctAnswer?: string;
  /** Right answers in a row, this one included. */
  combo?: number;
  /** Counts answers, so the praise varies. */
  turn?: number;
  onCheck: () => void;
  onContinue: () => void;
  onIdk: () => void;
  onDelete: () => void;
}) {
  const checked = status !== "active";
  const right = status === "correct";
  const bg = right ? "bg-greensoft" : status === "wrong" ? "bg-redsoft" : "bg-bg";
  const run = right && isRun(combo);
  return (
    // Sticky: on a phone a tall exercise (the zhuyin keyboard) must not push Check / Continue below the fold.
    <div className={`fx-sheet-bg sticky bottom-0 z-10 shrink-0 border-t-2 border-line ${bg}`}>
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 py-4">
        {checked && (
          <>
            <div className="pointer-events-none absolute bottom-full right-5 -mb-3">
              <div className="fx-peek relative">
                {right && <Burst n={run ? 16 : 10} spread={run ? 78 : 56} delay={260} />}
                <Lantern mood={right ? "cheer" : "oops"} size={run ? 112 : 96} />
              </div>
            </div>
            <div className="fx-sheet flex items-start gap-3 pr-24" role="status">
              <span
                className={`fx-badge mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  right ? "bg-green" : "bg-red"
                }`}
              >
                {run ? (
                  <Flame size={20} />
                ) : (
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                    <path
                      className="fx-draw"
                      d={right ? "M5 12.5l4.5 4.5L19 7.5" : "M7 7l10 10M17 7L7 17"}
                      fill="none"
                      stroke={right ? "var(--bg)" : "#fff"}
                      strokeWidth="3.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>
              <div className="min-w-0">
                {right ? (
                  <p className="text-xl font-extrabold leading-snug text-green">
                    {run ? `${combo} in a row!` : PRAISE[turn % PRAISE.length]}
                  </p>
                ) : (
                  <>
                    <p className="text-xl font-extrabold leading-snug text-red">Not quite.</p>
                    {correctAnswer && (
                      <p className="mt-1 text-lg leading-snug">
                        <span className="text-muted">Answer: </span>
                        <span className="font-semibold">{correctAnswer}</span>
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}
        {checked ? (
          <button
            onClick={onContinue}
            className={`btn3d w-full rounded-2xl px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide ${
              status === "wrong"
                ? "border-rededge bg-red text-white"
                : "border-greenedge bg-green text-bg"
            }`}
          >
            Continue
          </button>
        ) : (
          <div className="flex gap-3">
            <button
              onClick={card ? onContinue : onCheck}
              disabled={!card && !ready}
              className={`btn3d flex-[2] rounded-2xl border-greenedge bg-green px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg ${
                !card && ready ? "fx-wake" : ""
              }`}
            >
              {card ? "Continue" : "Check"}
            </button>
            {!card && (
              <button
                onClick={onIdk}
                title="Show the answer — counts as a miss"
                className="btn3d flex-1 rounded-2xl border-2 border-b-4 border-line bg-panel px-3 py-3.5 font-extrabold uppercase tracking-wide text-muted hover:text-ink"
              >
                Idk
              </button>
            )}
            <button
              onClick={onDelete}
              title="Delete a word from your course"
              className="btn3d flex-1 rounded-2xl border-b-4 border-rededge bg-red px-3 py-3.5 font-extrabold uppercase tracking-wide text-white"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
