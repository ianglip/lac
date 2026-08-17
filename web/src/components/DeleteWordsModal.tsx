// Card-level word deletion: pick which of the exercise's words to remove from
// the course entirely (same mechanism as skip; undoable in the Word bank).
import { useState } from "react";
import { api } from "../api";
import { useModalShell } from "../overlays";

export type DeletableWord = { t: string; g?: string };

export function DeleteWordsModal({
  words,
  onDone,
  onCancel,
}: {
  words: DeletableWord[];
  onDone: (deletedAny: boolean) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(words.length === 1 ? [words[0]!.t] : []),
  );
  const [busy, setBusy] = useState(false);
  useModalShell(onCancel);

  function toggle(t: string) {
    const next = new Set(selected);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setSelected(next);
  }

  async function confirm() {
    setBusy(true);
    try {
      await Promise.all(
        [...selected].map((trad) =>
          api("/api/words/skip", { method: "POST", body: JSON.stringify({ trad }) }).catch(
            () => {},
          ),
        ),
      );
      onDone(selected.size > 0);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border-2 border-line bg-panel p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-2 text-xl font-extrabold">Delete from your course?</h2>
        <p className="mb-4 text-muted">
          Deleted words are never taught, drilled, or used in generated lessons again. Undo any
          time in the Word bank.
        </p>
        <div className="mb-6 flex flex-wrap gap-2">
          {words.map((w) => (
            <button
              key={w.t}
              onClick={() => toggle(w.t)}
              className={`btn3d rounded-xl border-2 border-b-4 px-3.5 py-2 text-lg font-semibold ${
                selected.has(w.t)
                  ? "border-rededge bg-red text-white"
                  : "border-line bg-panel2"
              }`}
            >
              {w.t}
              {w.g && (
                <span className={`ml-2 text-xs ${selected.has(w.t) ? "text-white/80" : "text-muted"}`}>
                  {w.g}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="btn3d flex-1 rounded-xl border-2 border-b-4 border-line bg-panel2 px-4 py-2.5 font-bold"
          >
            Cancel
          </button>
          <button
            onClick={() => void confirm()}
            disabled={busy || selected.size === 0}
            className="btn3d flex-1 rounded-xl border-b-4 border-rededge bg-red px-4 py-2.5 font-bold text-white disabled:opacity-40"
          >
            {busy ? "…" : `Delete ${selected.size || ""}`.trim()}
          </button>
        </div>
      </div>
    </div>
  );
}
