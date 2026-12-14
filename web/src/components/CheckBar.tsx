// Bottom action bar + feedback sheet. Active state is a 1×3 row:
// [Check] [Idk] [Delete]. After checking it collapses to Continue.
export function CheckBar({
  status,
  ready,
  card,
  correctAnswer,
  onCheck,
  onContinue,
  onIdk,
  onDelete,
}: {
  status: "active" | "correct" | "wrong";
  ready: boolean;
  card: boolean;
  correctAnswer?: string;
  onCheck: () => void;
  onContinue: () => void;
  onIdk: () => void;
  onDelete: () => void;
}) {
  const checked = status !== "active";
  const bg =
    status === "correct" ? "bg-greensoft" : status === "wrong" ? "bg-redsoft" : "bg-panel";
  return (
    // Sticky: on a phone a tall exercise (the zhuyin keyboard) must not push Check / Continue below the fold.
    <div className={`sticky bottom-0 z-10 shrink-0 border-t-2 border-line ${checked ? bg : "bg-bg"}`}>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 py-4">
        {checked && (
          <div className="rise">
            {status === "correct" ? (
              <p className="text-xl font-extrabold leading-snug text-green">Nice!</p>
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
              className="btn3d flex-[2] rounded-2xl border-greenedge bg-green px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg"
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
