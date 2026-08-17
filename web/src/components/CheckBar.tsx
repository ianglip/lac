// Bottom action bar + feedback sheet (Duolingo-pattern check/continue flow).
export function CheckBar({
  status,
  ready,
  card,
  correctAnswer,
  onCheck,
  onContinue,
}: {
  status: "active" | "correct" | "wrong";
  ready: boolean;
  card: boolean;
  correctAnswer?: string;
  onCheck: () => void;
  onContinue: () => void;
}) {
  const checked = status !== "active";
  const bg =
    status === "correct" ? "bg-greensoft" : status === "wrong" ? "bg-redsoft" : "bg-panel";
  return (
    <div className={`shrink-0 border-t-2 border-line ${checked ? bg : "bg-bg"}`}>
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
        <button
          onClick={checked ? onContinue : card ? onContinue : onCheck}
          disabled={!checked && !ready && !card}
          className={`btn3d w-full rounded-2xl px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide ${
            status === "wrong"
              ? "border-rededge bg-red text-white"
              : "border-greenedge bg-green text-bg"
          }`}
        >
          {checked || card ? "Continue" : "Check"}
        </button>
      </div>
    </div>
  );
}
