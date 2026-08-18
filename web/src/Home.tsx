import { useEffect, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { loadKit, prefetchKit } from "./kit";
import { useSettings } from "./store";

type PackMeta = { id: number; kind: string; title: string; topic: string | null; rev: string };

export function Home({
  onStartPack,
  onOpenTopic,
  onOpenCourse,
  onOpenWords,
  onOpenHanzi,
}: {
  onStartPack: (packId: number, pack: Pack) => void;
  onOpenTopic: () => void;
  onOpenCourse: () => void;
  onOpenWords: () => void;
  onOpenHanzi: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ due: number; errors: number } | null>(null);
  const [recent, setRecent] = useState<PackMeta[] | null>(null);
  const [sounds, setSounds] = useState<{ id: number; title: string; rev: string } | null>(null);
  const { phonetics, cyclePhonetics, sound, toggleSound } = useSettings();

  useEffect(() => {
    api<{ due: number; errors: number }>("/api/review/summary")
      .then(setSummary)
      .catch(() => {});
    api<{ packs: PackMeta[] }>("/api/packs/recent")
      .then((r) => {
        setRecent(r.packs);
        // fast-loading: warm the kits for the lessons most likely to be opened
        for (const p of r.packs.slice(0, 3)) prefetchKit(p.id, p.rev);
      })
      .catch(() => setRecent([]));
    api<{ empty?: true; id: number; title: string; rev: string }>("/api/sounds")
      .then((r) => {
        if (r.empty) return;
        setSounds(r);
        prefetchKit(r.id, r.rev);
      })
      .catch(() => {});
  }, []);

  async function startPack(meta: PackMeta) {
    setBusy(true);
    setError(null);
    try {
      const pack = await loadKit(meta.id, meta.rev);
      onStartPack(meta.id, pack);
    } catch {
      setError("Couldn't load that lesson.");
    } finally {
      setBusy(false);
    }
  }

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

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-10 flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight text-green">lac</h1>
        <div className="flex gap-2">
          <button
            onClick={cyclePhonetics}
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold"
            title="Readings: pinyin, or zhuyin with pinyin underneath"
          >
            {phonetics === "zhuyin" ? "ㄅㄆ+pīn" : "pīn"}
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
        {sounds && (
          <button
            onClick={() => void startPack({ ...sounds, kind: "lesson", topic: "sounds-primer" })}
            disabled={busy}
            className="btn3d rounded-2xl border-2 border-b-4 border-blue bg-bluesoft px-6 py-5 text-left"
          >
            <div className="text-xl font-extrabold">🔊 Sounds &amp; tones</div>
            <div className="text-sm text-muted">
              The four tones, the pinyin traps, zhuyin — start here
            </div>
          </button>
        )}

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
          onClick={onOpenCourse}
          className="btn3d rounded-2xl border-b-4 border-greenedge bg-green px-6 py-5 text-left text-bg"
        >
          <div className="text-xl font-extrabold">Course</div>
          <div className="text-sm font-semibold opacity-80">
            Your Elementary → TOCFL 3 path, lesson by lesson
          </div>
        </button>

        <button
          onClick={onOpenTopic}
          className="btn3d rounded-2xl border-2 border-b-4 border-line bg-panel px-6 py-5 text-left"
        >
          <div className="text-xl font-extrabold">Topic of the day</div>
          <div className="text-sm text-muted">Type any scenario, get a custom lesson with audio</div>
        </button>

        <div className="flex gap-4">
          <button
            onClick={onOpenWords}
            className="btn3d flex-1 rounded-2xl border-2 border-b-4 border-line bg-panel px-5 py-4 text-left"
          >
            <div className="font-extrabold">📚 Word bank</div>
            <div className="text-xs text-muted">Search · skip · review state</div>
          </button>
          <button
            onClick={onOpenHanzi}
            className="btn3d flex-1 rounded-2xl border-2 border-b-4 border-line bg-panel px-5 py-4 text-left"
          >
            <div className="font-extrabold">✍️ Hanzi</div>
            <div className="text-xs text-muted">Stroke guide · writing drills</div>
          </button>
        </div>
      </div>

      {error && <p className="mt-4 text-red">{error}</p>}

      <section className="mt-10">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Lessons</h2>
        {recent === null ? (
          <p className="text-muted">…</p>
        ) : recent.length === 0 ? (
          <p className="text-muted">No lessons yet — build one from a topic.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {recent.map((p) => (
              <button
                key={p.id}
                disabled={busy}
                onClick={() => void startPack(p)}
                className="btn3d flex items-center justify-between rounded-xl border-2 border-b-4 border-line bg-panel px-4 py-3 text-left"
              >
                <span className="font-semibold">{p.title}</span>
                <span className="ml-3 shrink-0 rounded-full bg-panel2 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">
                  {p.kind === "topic" ? "topic" : "lesson"}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
