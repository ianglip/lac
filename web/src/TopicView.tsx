// Topic-of-the-day: type any scenario, watch the lesson get written and voiced,
// then play it like any other pack.
import { useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { loadKit } from "./kit";

type Stage =
  | { name: "input" }
  | { name: "writing" }
  | { name: "voicing"; total: number; remaining: number; title: string }
  | { name: "error"; message: string };

const SUGGESTIONS = [
  "Ordering at a burger restaurant",
  "夜市 street food crawl",
  "Ordering bubble tea exactly how I like it",
  "Asking for directions on the MRT",
  "Checking into a hotel in Taipei",
];

export function TopicView({
  onStart,
  onExit,
}: {
  onStart: (packId: number, pack: Pack) => void;
  onExit: () => void;
}) {
  const [topic, setTopic] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "input" });

  async function generate(t: string) {
    const chosen = t.trim();
    if (!chosen) return;
    setStage({ name: "writing" });
    try {
      const gen = await api<{ id: number; sentences: number; title: string }>(
        "/api/topic/generate",
        { method: "POST", body: JSON.stringify({ topic: chosen }) },
      );
      let remaining = Infinity;
      setStage({ name: "voicing", total: gen.sentences, remaining: gen.sentences, title: gen.title });
      while (remaining > 0) {
        const v = await api<{ remaining: number; status: string }>(`/api/pack/${gen.id}/voice`, {
          method: "POST",
          body: "{}",
        });
        remaining = v.remaining;
        setStage({ name: "voicing", total: gen.sentences, remaining, title: gen.title });
        if (v.status === "ready") break;
      }
      const meta = await api<{ id: number; rev: string }>(`/api/pack/${gen.id}`);
      const pack = await loadKit(gen.id, meta.rev);
      onStart(gen.id, pack);
    } catch (err) {
      setStage({ name: "error", message: err instanceof Error ? err.message : "failed" });
    }
  }

  if (stage.name === "writing" || stage.name === "voicing") {
    const voiced = stage.name === "voicing" ? stage.total - stage.remaining : 0;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="mb-5 animate-pulse text-6xl">✍️</div>
        <h1 className="mb-2 text-2xl font-extrabold">
          {stage.name === "writing" ? "Writing your lesson…" : stage.title}
        </h1>
        <p className="mb-6 text-muted">
          {stage.name === "writing"
            ? "Claude is building exercises around your topic (30–90s)"
            : `Recording Taiwan-Mandarin audio · ${voiced}/${stage.total} sentences`}
        </p>
        <div className="h-3 w-64 overflow-hidden rounded-full bg-panel2">
          <div
            className="h-full rounded-full bg-gold transition-[width] duration-500"
            style={{
              width:
                stage.name === "writing"
                  ? "18%"
                  : `${20 + Math.round((80 * voiced) / Math.max(1, stage.total))}%`,
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-8 flex items-center gap-4">
        <button onClick={onExit} aria-label="Back" className="text-2xl text-muted hover:text-ink">
          ←
        </button>
        <h1 className="text-2xl font-extrabold">Topic of the day</h1>
      </header>

      <p className="mb-4 text-muted">
        Name any scenario — you'll get a one-off lesson with the vocabulary, patterns, and
        audio you'd need for it in Taiwan.
      </p>

      <textarea
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void generate(topic);
          }
        }}
        placeholder='e.g. "Ordering at a burger restaurant"'
        rows={2}
        autoFocus
        className="mb-3 w-full resize-none rounded-2xl border-2 border-line bg-panel px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-gold"
      />
      <button
        onClick={() => void generate(topic)}
        disabled={!topic.trim()}
        className="btn3d mb-8 w-full rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg disabled:opacity-40"
      >
        Build my lesson
      </button>

      {stage.name === "error" && (
        <p className="mb-6 rounded-xl border-2 border-red bg-redsoft px-4 py-3 text-sm">
          {stage.message}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => setTopic(s)}
            className="rounded-full border-2 border-line bg-panel px-3.5 py-1.5 text-sm text-muted hover:border-gold hover:text-ink"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
