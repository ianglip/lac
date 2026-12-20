// Lessons: the authored path (three tracks, one clear next lesson) and the
// archive of lessons the old generator wrote, still playable.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Pack } from "../../../../shared/schemas";
import { api } from "../../api";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import { Burst } from "../../fx/motion";
import { loadKit } from "../../kit";
import type { ScreenProps } from "../../nav";

type Tab = "path" | "archive";
type Lesson = {
  id: number;
  slug: string;
  unit: number;
  ord: number;
  title: string;
  focus: string;
  grammar: string[];
  exercises: number;
  minutes: number;
  doneAt: number | null;
};
type TrackPath = {
  track: string;
  title: string;
  blurb: string;
  done: number;
  total: number;
  next: number | null;
  units: Array<{ unit: number; title: string | null; lessons: Lesson[] }>;
};
type LessonPath = { tracks: TrackPath[]; next: number | null };
type Archived = { id: number; kind: string; title: string; topic: string | null; created_at: number; rev: string };

export function LessonsScreen({ nav, tab: initial = "path" }: ScreenProps & { tab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  const [path, setPath] = useState<LessonPath | null>(null);
  const [archive, setArchive] = useState<Archived[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const playing = useRef(false); // the screen stays mounted under the player: keep its keys quiet meanwhile

  const refresh = useCallback(() => {
    api<LessonPath>("/api/lessons")
      .then(setPath)
      .catch(() => setError("Couldn't load the lesson path."));
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    if (tab !== "archive" || archive) return;
    api<{ packs: Archived[] }>("/api/packs/archive")
      .then((r) => setArchive(r.packs))
      .catch(() => setError("Couldn't load the archive."));
  }, [tab, archive]);

  const start = useCallback(
    async (id: number, load: () => Promise<Pack>, onComplete?: () => void) => {
      if (playing.current || busy !== null) return;
      setBusy(id);
      setError(null);
      try {
        const pack = await load();
        playing.current = true;
        nav.play(pack, {
          packId: id,
          onComplete,
          onClose: () => {
            playing.current = false;
            refresh();
          },
        });
      } catch {
        setError("Couldn't load that lesson.");
      } finally {
        setBusy(null);
      }
    },
    [busy, nav, refresh],
  );
  const playLesson = useCallback(
    (id: number) =>
      void start(
        id,
        async () => (await api<{ data: Pack }>(`/api/pack/${id}`)).data,
        () => void api(`/api/lessons/${id}/done`, { method: "POST", body: "{}" }).catch(() => {}),
      ),
    [start],
  );
  const playArchived = (p: Archived) => void start(p.id, () => loadKit(p.id, p.rev));

  // Enter starts the next lesson.
  const next = path?.next ?? null;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Enter" || playing.current || tab !== "path" || next === null) return;
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      playLesson(next);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, tab, playLesson]);

  return (
    <Screen>
      <ScreenHeader title="Lessons" onBack={nav.home} />
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-2xl border-2 border-line bg-panel p-1" role="tablist">
        {(["path", "archive"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-sm font-extrabold uppercase tracking-wide ${
              tab === t ? "bg-panel2 text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {t === "path" ? "Path" : "Archive"}
          </button>
        ))}
      </div>
      {error && <p className="mb-4 text-red">{error}</p>}
      {tab === "path" ? (
        <PathTab path={path} busy={busy} onPlay={playLesson} />
      ) : (
        <ArchiveTab packs={archive} busy={busy} onPlay={playArchived} />
      )}
    </Screen>
  );
}

function PathTab({ path, busy, onPlay }: { path: LessonPath | null; busy: number | null; onPlay: (id: number) => void }) {
  const fresh = useFreshlyDone(path);
  if (!path) return <p className="text-muted">…</p>;
  const all = path.tracks.flatMap((t) => t.units.flatMap((u) => u.lessons.map((l) => ({ ...l, track: t.title }))));
  if (all.length === 0) return <p className="text-muted">No lessons installed yet.</p>;
  const next = all.find((l) => l.id === path.next);
  return (
    <div className="flex flex-col gap-8">
      {next ? (
        <section className="rounded-2xl border-2 border-green bg-greensoft p-5">
          <div className="mb-1 text-xs font-bold uppercase tracking-widest text-green">Next · {next.track}</div>
          <h2 className="text-2xl font-extrabold leading-tight">{next.title}</h2>
          <p className="mt-2 text-base leading-snug">
            <span className="font-bold text-gold">After this: </span>
            {next.focus}
          </p>
          <div className="mt-4 flex items-center justify-between gap-4">
            <span className="text-sm text-muted">
              {next.exercises} steps · ~{next.minutes} min
            </span>
            <button
              onClick={() => onPlay(next.id)}
              disabled={busy !== null}
              className="btn3d rounded-2xl border-greenedge bg-green px-8 py-3 text-lg font-extrabold uppercase tracking-wide text-bg"
            >
              {busy === next.id ? "…" : "Start"}
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border-2 border-line bg-panel p-5">
          <h2 className="text-xl font-extrabold">Path complete</h2>
          <p className="mt-1 text-sm text-muted">Every lesson is done. Replay any of them below.</p>
        </section>
      )}

      {path.tracks.map((t) => (
        <section key={t.track}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold">{t.title}</h2>
            <span className="text-sm font-bold text-muted">
              {t.done}/{t.total}
            </span>
          </div>
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-panel2">
            <div
              className="fx-bar h-full rounded-full bg-green"
              style={{ width: `${t.total ? (100 * t.done) / t.total : 0}%` }}
            />
          </div>
          <p className="mb-3 text-xs text-muted">{t.blurb}</p>
          {t.total === 0 && <p className="text-sm text-muted">Nothing here yet.</p>}
          {t.units.map((u) => (
            <div key={u.unit} className="mb-3">
              {(t.units.length > 1 || u.title) && (
                <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">{u.title ?? `Unit ${u.unit}`}</h3>
              )}
              <div className="flex flex-col gap-2">
                {u.lessons.map((l) => (
                  <LessonRow
                    key={l.id}
                    lesson={l}
                    isNext={l.id === t.next}
                    fresh={fresh.has(l.id)}
                    busy={busy}
                    onPlay={onPlay}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/** Lessons finished since the path was last loaded (none on the first load). */
function useFreshlyDone(path: LessonPath | null): ReadonlySet<number> {
  const known = useRef<Set<number> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    if (!path) return;
    const done = new Set(
      path.tracks.flatMap((t) => t.units.flatMap((u) => u.lessons.filter((l) => l.doneAt !== null).map((l) => l.id))),
    );
    const before = known.current;
    known.current = done;
    if (before) setFresh(new Set([...done].filter((id) => !before.has(id))));
  }, [path]);
  return fresh;
}

function LessonRow({
  lesson: l,
  isNext,
  fresh,
  busy,
  onPlay,
}: {
  lesson: Lesson;
  isNext: boolean;
  /** Finished a moment ago: its tick pops. */
  fresh: boolean;
  busy: number | null;
  onPlay: (id: number) => void;
}) {
  const done = l.doneAt !== null;
  return (
    <button
      onClick={() => onPlay(l.id)}
      disabled={busy !== null}
      className={`btn3d flex w-full items-start gap-3 rounded-2xl border-2 border-b-4 bg-panel px-4 py-3 text-left ${
        isNext ? "border-green" : "border-line"
      }`}
    >
      <span
        className={`relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
          fresh ? "fx-badge" : ""
        } ${
          done ? "bg-green text-bg" : isNext ? "border-2 border-green text-green" : "border-2 border-line text-muted"
        }`}
        aria-label={done ? "done" : undefined}
      >
        {fresh && <Burst n={10} spread={44} delay={200} />}
        {done ? "✓" : l.ord}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold leading-snug">{l.title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-muted">{l.focus}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap pt-1 text-xs text-muted">{busy === l.id ? "…" : `~${l.minutes} min`}</span>
    </button>
  );
}

const KIND_LABEL: Record<string, string> = { lesson: "Course", topic: "Topic" };
const day = (unix: number): string =>
  new Date(unix * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

function ArchiveTab({
  packs,
  busy,
  onPlay,
}: {
  packs: Archived[] | null;
  busy: number | null;
  onPlay: (p: Archived) => void;
}) {
  if (!packs) return <p className="text-muted">…</p>;
  if (packs.length === 0) return <p className="text-muted">No archived lessons.</p>;
  return (
    <div>
      <p className="mb-3 text-xs text-muted">Lessons the old generator wrote. Not on the path, still playable.</p>
      <div className="flex flex-col gap-2">
        {packs.map((p) => (
          <button
            key={p.id}
            onClick={() => onPlay(p)}
            disabled={busy !== null}
            className="btn3d flex w-full items-center gap-3 rounded-2xl border-2 border-b-4 border-line bg-panel px-4 py-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold leading-snug">{p.title}</span>
              <span className="mt-0.5 block text-xs text-muted">
                {KIND_LABEL[p.kind] ?? p.kind} · {day(p.created_at)}
              </span>
            </span>
            <span className="shrink-0 text-muted">{busy === p.id ? "…" : "›"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
