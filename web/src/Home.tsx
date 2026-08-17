import { useEffect, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { useSettings } from "./store";

export function Home({
  onStartPack,
  onOpenTopic,
}: {
  onStartPack: (packId: number, pack: Pack) => void;
  onOpenTopic: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ due: number; errors: number } | null>(null);
  const { phonetics, cyclePhonetics, sound, toggleSound } = useSettings();

  useEffect(() => {
    api<{ due: number; errors: number }>("/api/review/summary")
      .then(setSummary)
      .catch(() => {});
  }, []);

  async function startReview() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ empty?: true; id?: number; data?: Pack }>("/api/review/start", {
        method: "POST",
        body: "{}",
      });
      if (res.empty || !res.id || !res.data) {
        setError("Nothing to review yet — play a lesson first.");
        return;
      }
      onStartPack(res.id, res.data);
    } catch {
      setError("Couldn't build a review session.");
    } finally {
      setBusy(false);
    }
  }

  async function startPack(id: number) {
    setBusy(true);
    setError(null);
    try {
      const row = await api<{ id: number; data: Pack }>(`/api/pack/${id}`);
      onStartPack(row.id, row.data);
    } catch {
      setError("Couldn't load that lesson.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-10 flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight text-green">lac</h1>
        <div className="flex gap-2">
          <button
            onClick={cyclePhonetics}
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold"
            title="Reading display"
          >
            {phonetics === "pinyin" ? "pīn" : phonetics === "zhuyin" ? "ㄅㄆ" : "—"}
          </button>
          <button
            onClick={toggleSound}
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm"
            title="Sound effects"
          >
            {sound ? "🔔" : "🔕"}
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        <button
          onClick={() => void startReview()}
          disabled={busy || !summary || summary.due + summary.errors === 0}
          className="btn3d rounded-2xl border-b-4 border-b-amber-700 bg-gold px-6 py-5 text-left text-bg disabled:border-line disabled:bg-panel disabled:text-muted"
        >
          <div className="text-xl font-extrabold">Review</div>
          <div className="text-sm font-semibold opacity-80">
            {summary === null
              ? "…"
              : summary.due > 0
                ? `${summary.due} due${summary.errors ? ` · ${summary.errors} trouble spots` : ""}`
                : summary.errors > 0
                  ? `${summary.errors} trouble spots to drill`
                  : "All caught up"}
          </div>
        </button>

        <button
          onClick={() => void startPack(1)}
          disabled={busy}
          className="btn3d rounded-2xl border-b-4 border-greenedge bg-green px-6 py-5 text-left text-bg"
        >
          <div className="text-xl font-extrabold">Demo lesson</div>
          <div className="text-sm font-semibold opacity-80">點餐 · Ordering food — every exercise type</div>
        </button>

        <div className="rounded-2xl border-2 border-line bg-panel px-6 py-5 opacity-60">
          <div className="text-xl font-extrabold">Course</div>
          <div className="text-sm text-muted">Placement test + adaptive course path — coming next</div>
        </div>

        <button
          onClick={onOpenTopic}
          className="btn3d rounded-2xl border-2 border-b-4 border-line bg-panel px-6 py-5 text-left"
        >
          <div className="text-xl font-extrabold">Topic of the day</div>
          <div className="text-sm text-muted">Type any scenario, get a custom lesson with audio</div>
        </button>
      </div>

      {error && <p className="mt-4 text-red">{error}</p>}
    </div>
  );
}
