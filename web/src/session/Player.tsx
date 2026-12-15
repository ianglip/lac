// Session player: runs a pack's exercises with Duolingo-style flow —
// check → feedback → continue, wrong answers requeued once at the end.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Exercise, Pack } from "../../../shared/schemas";
import { api } from "../api";
import { stopClip } from "../audio";
import { CheckBar } from "../components/CheckBar";
import { DeleteWordsModal, type DeletableWord } from "../components/DeleteWordsModal";
import { ExerciseView, isCard, replayExercise, type Grade, type Wire } from "../components/exercises";
import type { SessionResult } from "../nav";
import { useModalOpen } from "../overlays";
import { playSfx, preloadSfx } from "../sfx";
import { phoneticsLabel, useSettings } from "../store";

type Status = "active" | "correct" | "wrong";

export function Player({
  packId,
  pack,
  onExit,
  onComplete,
}: {
  /** Stored pack id, or null for a drill pack built on demand. */
  packId: number | null;
  pack: Pack;
  onExit: () => void;
  onComplete?: (result: SessionResult) => void;
}) {
  // "speak" is retired — archived lessons still contain it, so drop it here.
  const exercises = useMemo(() => pack.exercises.filter((e) => e.type !== "speak"), [pack]);
  const [queue, setQueue] = useState<number[]>(() => [...exercises.keys()]);
  const [pos, setPos] = useState(0);
  const [status, setStatus] = useState<Status>("active");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [nonce, setNonce] = useState(0); // remounts exercise on requeue repeats
  const [results, setResults] = useState<{ total: number; correct: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const wire = useRef<Wire>({ ready: false, grade: () => ({ correct: false }) });
  const [ready, setReady] = useState(false);
  const requeued = useRef<Set<number>>(new Set());
  const stats = useRef({ answered: 0, correct: 0 });
  const startedAt = useRef(Date.now());
  const phonetics = useSettings((s) => s.phonetics);
  const cyclePhonetics = useSettings((s) => s.cyclePhonetics);
  const modalOpen = useModalOpen();

  useEffect(() => preloadSfx(), []);
  // Leaving a lesson mid-clip shouldn't leave audio playing over the next screen.
  useEffect(() => stopClip, []);

  const exIdx = queue[pos];
  const exercise: Exercise | undefined = exIdx === undefined ? undefined : exercises[exIdx];
  const card = exercise ? isCard(exercise) : false;

  function onWire(w: Wire) {
    wire.current = w;
    setReady(w.ready);
  }

  function check() {
    if (!exercise || status !== "active") return;
    const g = wire.current.grade();
    setGrade(g);
    setStatus(g.correct ? "correct" : "wrong");
    if (!card) {
      stats.current.answered++;
      if (g.correct) stats.current.correct++;
    }
    void api("/api/attempts", {
      method: "POST",
      body: JSON.stringify({
        packId,
        exerciseId: exercise.id,
        exerciseType: exercise.type,
        itemIds: exercise.itemIds,
        correct: g.correct,
        detail: g.detail,
      }),
    }).catch(() => {});
  }

  function advance(nextQueue: number[]) {
    if (pos + 1 >= nextQueue.length) {
      playSfx("complete");
      setResults({ total: stats.current.answered, correct: stats.current.correct });
      onComplete?.({
        total: stats.current.answered,
        correct: stats.current.correct,
        ms: Date.now() - startedAt.current,
      });
      return;
    }
    setPos(pos + 1);
    setStatus("active");
    setGrade(null);
    setReady(false);
    setNonce((n) => n + 1);
  }

  function cont() {
    if (!exercise) return;
    let nextQueue = queue;
    if (status === "wrong" && exIdx !== undefined && !requeued.current.has(exIdx)) {
      requeued.current.add(exIdx);
      nextQueue = [...queue, exIdx];
      setQueue(nextQueue);
    }
    if (card && status === "active") {
      // cards skip grading entirely
      void api("/api/attempts", {
        method: "POST",
        body: JSON.stringify({
          packId,
          exerciseId: exercise.id,
          exerciseType: exercise.type,
          itemIds: exercise.itemIds,
          correct: true,
          detail: { card: true },
        }),
      }).catch(() => {});
    }
    advance(nextQueue);
  }

  // Skip: move on without answering — nothing is recorded, nothing requeued.
  function skip() {
    if (!exercise || status !== "active") return;
    stopClip();
    advance(queue);
  }

  // Back: the previous card again, fresh. What was already answered stays recorded.
  function back() {
    if (pos === 0) return;
    stopClip();
    setPos(pos - 1);
    setStatus("active");
    setGrade(null);
    setReady(false);
    setNonce((n) => n + 1);
  }

  // "Idk": reveal the answer, counted as a miss (requeues + trains FSRS as a lapse).
  function giveUp() {
    if (!exercise || status !== "active" || card) return;
    const g = wire.current.grade();
    const forced = { ...g, correct: false, detail: { ...(g.detail ?? {}), idk: true } };
    setGrade(forced);
    setStatus("wrong");
    stats.current.answered++;
    void api("/api/attempts", {
      method: "POST",
      body: JSON.stringify({
        packId,
        exerciseId: exercise.id,
        exerciseType: exercise.type,
        itemIds: exercise.itemIds,
        correct: false,
        detail: forced.detail,
      }),
    }).catch(() => {});
  }

  // Keyboard: Enter check/continue, 1-9 tiles, R replay, ← back, → skip.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (modalOpen) return; // a dialog is up — it owns the keyboard
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const submit = e.key === "Enter" || e.key === " ";
      if (results) {
        if (submit) onExit();
        return;
      }
      if (submit) {
        e.preventDefault();
        if (status !== "active" || card) cont();
        else if (ready) check();
      } else if (/^[1-9]$/.test(e.key) && status === "active") {
        const el = document.querySelector<HTMLButtonElement>(
          `[data-tile="${e.key}"]:not(:disabled)`,
        );
        el?.click();
      } else if (e.key.toLowerCase() === "r" && exercise) {
        replayExercise(exercise);
      } else if (e.key === "ArrowLeft") {
        back();
      } else if (e.key === "ArrowRight" && status === "active") {
        skip();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const progress = useMemo(
    () => (queue.length === 0 ? 0 : Math.min(1, pos / queue.length)),
    [pos, queue.length],
  );

  if (results) {
    const pct = results.total === 0 ? 100 : Math.round((100 * results.correct) / results.total);
    const mins = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 text-6xl">{pct >= 80 ? "🌟" : "💪"}</div>
        <h1 className="mb-2 text-3xl font-extrabold">Session complete</h1>
        <p className="mb-8 text-lg text-muted">
          {results.correct}/{results.total} correct ({pct}%) · ~{mins} min
        </p>
        <button
          onClick={onExit}
          className="btn3d rounded-2xl border-greenedge bg-green px-10 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg"
        >
          Done
        </button>
      </div>
    );
  }

  if (!exercise) return null;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-2.5 px-5 pb-2 pt-5 sm:gap-4">
        <button onClick={onExit} aria-label="Exit lesson" className="text-2xl text-muted hover:text-ink">
          ✕
        </button>
        <button
          onClick={back}
          disabled={pos === 0}
          aria-label="Previous card"
          title="Previous card (←)"
          className="rounded-xl border-2 border-line bg-panel px-2.5 py-1 text-sm font-bold text-muted hover:text-ink disabled:opacity-30"
        >
          ‹ Back
        </button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-panel2">
          <div
            className="h-full rounded-full bg-green transition-[width] duration-300"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <button
          onClick={skip}
          disabled={status !== "active"}
          aria-label="Skip this card"
          title="Skip — move on without answering, nothing is recorded (→)"
          className="rounded-xl border-2 border-line bg-panel px-2.5 py-1 text-sm font-bold text-muted hover:text-ink disabled:opacity-30"
        >
          Skip ›
        </button>
        <button
          onClick={cyclePhonetics}
          className="rounded-xl border-2 border-line bg-panel px-2.5 py-1 text-sm font-bold"
          title="Readings: pinyin, zhuyin with pinyin underneath, or zhuyin alone once unlocked"
        >
          {phoneticsLabel(phonetics)}
        </button>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <ExerciseView key={`${exIdx}-${nonce}`} exercise={exercise} status={status} onWire={onWire} />
      </main>
      <CheckBar
        status={status}
        ready={ready}
        card={card}
        correctAnswer={grade?.correctAnswer}
        onCheck={check}
        onContinue={cont}
        onIdk={giveUp}
        onDelete={() => setDeleting(true)}
      />
      {deleting && exercise && (
        <DeleteWordsModal
          words={exerciseWords(exercise)}
          onCancel={() => setDeleting(false)}
          onDone={(deletedAny) => {
            setDeleting(false);
            if (deletedAny) advance(queue);
          }}
        />
      )}
    </div>
  );
}

const HAN_RE = /[㐀-鿿]/;

/** The exercise's deletable words (unique Han tokens with glosses). */
function exerciseWords(e: Exercise): DeletableWord[] {
  const out = new Map<string, string | undefined>();
  const addTok = (t?: { t?: string; g?: string }) => {
    if (t?.t && HAN_RE.test(t.t) && !out.has(t.t)) out.set(t.t, t.g);
  };
  if ("sentence" in e) e.sentence.tokens.forEach(addTok);
  if (e.type === "pattern_card") e.examples.forEach((s) => s.tokens.forEach(addTok));
  if (e.type === "match_pairs") e.pairs.forEach((p) => addTok(p.zh));
  if (e.type === "choice_gloss") addTok(e.word);
  if (e.type === "sound_card") addTok(e.word);
  if (e.type === "choice_word") addTok(e.options.find((o) => o.t === e.answer) ?? { t: e.answer });
  if (e.type === "write_char") out.set(e.char, e.gloss);
  if (e.type === "etym_card") out.set(e.char, e.meaning);
  return [...out.entries()].map(([t, g]) => ({ t, g }));
}
