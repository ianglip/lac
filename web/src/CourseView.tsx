// Course path: generated unit skeleton, lesson bubbles, on-demand generation
// with background prefetch of the current lesson so "Start" is instant.
import { useEffect, useRef, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { loadKit } from "./kit";

type Lesson = { title: string; focus: string; packId?: number; done?: boolean };
type Unit = {
  id: number;
  ord: number;
  title: string;
  goal: string;
  grammar: string[];
  lessons: Lesson[];
};
type Course = { units: Unit[]; pos: { unit: number; lesson: number } };

type GenStage =
  | { name: "idle" }
  | { name: "writing"; unit: number; lesson: number }
  | { name: "voicing"; unit: number; lesson: number; total: number; remaining: number };

export function CourseView({
  onStart,
  onExit,
}: {
  onStart: (packId: number, pack: Pack, courseRef: { unit: number; lesson: number }) => void;
  onExit: () => void;
}) {
  const [course, setCourse] = useState<Course | null>(null);
  const [initBusy, setInitBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gen, setGen] = useState<GenStage>({ name: "idle" });
  const [opening, setOpening] = useState(false);
  const prefetching = useRef(false);

  async function refresh() {
    const c = await api<Course>("/api/course");
    setCourse(c);
    return c;
  }

  useEffect(() => {
    refresh()
      .then((c) => void prefetchCurrent(c))
      .catch(() => setError("Couldn't load the course."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Make sure the current lesson's pack exists + is voiced (background). */
  async function prefetchCurrent(c: Course) {
    if (prefetching.current || c.units.length === 0) return;
    const unit = c.units.find((u) => u.ord === c.pos.unit);
    const lesson = unit?.lessons[c.pos.lesson];
    if (!unit || !lesson) return;
    prefetching.current = true;
    try {
      await ensureLesson(unit.ord, c.pos.lesson, true);
    } finally {
      prefetching.current = false;
    }
  }

  /** Generate + voice a lesson if needed; returns its packId. */
  async function ensureLesson(unitOrd: number, lessonIdx: number, quiet: boolean): Promise<number> {
    if (!quiet) setGen({ name: "writing", unit: unitOrd, lesson: lessonIdx });
    const g = await api<{ id: number; sentences: number; existing?: boolean }>(
      "/api/course/lesson",
      { method: "POST", body: JSON.stringify({ unit: unitOrd, lesson: lessonIdx }) },
    );
    if (!g.existing) {
      let remaining = Infinity;
      let total = g.sentences;
      while (remaining > 0) {
        const v = await api<{ remaining: number; status: string }>(`/api/pack/${g.id}/voice`, {
          method: "POST",
          body: "{}",
        });
        remaining = v.remaining;
        if (!quiet) setGen({ name: "voicing", unit: unitOrd, lesson: lessonIdx, total, remaining });
        if (v.status === "ready") break;
      }
      await refresh();
    } else {
      // pack existed but may still need voicing (e.g. interrupted earlier)
      let status = "voicing";
      while (status !== "ready") {
        const v = await api<{ remaining: number; status: string }>(`/api/pack/${g.id}/voice`, {
          method: "POST",
          body: "{}",
        });
        status = v.status;
        if (v.remaining === 0) break;
      }
    }
    if (!quiet) setGen({ name: "idle" });
    return g.id;
  }

  async function open(unitOrd: number, lessonIdx: number, packId?: number) {
    setOpening(true);
    setError(null);
    try {
      const id = packId ?? (await ensureLesson(unitOrd, lessonIdx, false));
      const meta = await api<{ id: number; rev: string; status: string }>(`/api/pack/${id}`);
      const pack = await loadKit(id, meta.rev);
      onStart(id, pack, { unit: unitOrd, lesson: lessonIdx });
    } catch (err) {
      setGen({ name: "idle" });
      setError(err instanceof Error ? err.message : "Couldn't open the lesson.");
    } finally {
      setOpening(false);
    }
  }

  async function initCourse() {
    setInitBusy(true);
    setError(null);
    try {
      await api("/api/course/init", { method: "POST", body: "{}" });
      const c = await refresh();
      void prefetchCurrent(c);
    } catch {
      setError("Course generation failed — try again.");
    } finally {
      setInitBusy(false);
    }
  }

  if (gen.name !== "idle") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="mb-5 animate-pulse text-6xl">📖</div>
        <h1 className="mb-2 text-2xl font-extrabold">
          Unit {gen.unit} · Lesson {gen.lesson + 1}
        </h1>
        <p className="mb-6 text-muted">
          {gen.name === "writing"
            ? "Writing this lesson around your level (30–90s)…"
            : `Recording audio · ${gen.total - gen.remaining}/${gen.total}`}
        </p>
        <div className="h-3 w-64 overflow-hidden rounded-full bg-panel2">
          <div
            className="h-full rounded-full bg-green transition-[width] duration-500"
            style={{
              width:
                gen.name === "writing"
                  ? "18%"
                  : `${20 + Math.round((80 * (gen.total - gen.remaining)) / Math.max(1, gen.total))}%`,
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
        <h1 className="text-2xl font-extrabold">Course</h1>
      </header>

      {error && (
        <p className="mb-4 rounded-xl border-2 border-red bg-redsoft px-4 py-3 text-sm">{error}</p>
      )}

      {course === null ? (
        <p className="text-muted">…</p>
      ) : course.units.length === 0 ? (
        <div className="rounded-2xl border-2 border-line bg-panel p-6">
          <h2 className="mb-2 text-xl font-extrabold">No course yet</h2>
          <p className="mb-5 text-muted">
            I'll design a 12-unit Elementary → TOCFL 3 path themed on real Taiwan scenarios.
            Takes about a minute; lessons themselves are written as you reach them.
          </p>
          <button
            onClick={() => void initCourse()}
            disabled={initBusy}
            className="btn3d w-full rounded-2xl border-b-4 border-greenedge bg-green px-4 py-3.5 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
          >
            {initBusy ? "Designing…" : "Generate my course"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {course.units.map((u) => {
            const unitState =
              u.ord < course.pos.unit ? "done" : u.ord === course.pos.unit ? "current" : "locked";
            return (
              <div
                key={u.id}
                className={`rounded-2xl border-2 px-5 py-4 ${
                  unitState === "current"
                    ? "border-green bg-panel"
                    : unitState === "done"
                      ? "border-greensoft bg-panel opacity-80"
                      : "border-line bg-panel opacity-45"
                }`}
              >
                <div className="mb-1 flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-extrabold">
                    <span className="mr-2 text-muted">U{u.ord}</span>
                    {u.title}
                  </h2>
                  {unitState === "done" && <span className="text-green">✓</span>}
                </div>
                <p className="mb-3 text-sm text-muted">{u.goal}</p>
                <div className="flex gap-2">
                  {u.lessons.map((l, i) => {
                    const isDone =
                      l.done || u.ord < course.pos.unit ||
                      (u.ord === course.pos.unit && i < course.pos.lesson);
                    const isCurrent = u.ord === course.pos.unit && i === course.pos.lesson;
                    return (
                      <button
                        key={i}
                        disabled={opening || (!isDone && !isCurrent)}
                        onClick={() => void open(u.ord, i, l.packId)}
                        title={l.title}
                        className={`btn3d flex-1 rounded-xl border-2 border-b-4 px-3 py-2.5 text-sm font-bold ${
                          isCurrent
                            ? "border-greenedge bg-green text-bg"
                            : isDone
                              ? "border-line bg-panel2"
                              : "border-line bg-panel text-muted"
                        }`}
                      >
                        {isDone ? "✓ " : ""}
                        {i + 1}. {l.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
