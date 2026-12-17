// Session player: runs a pack's exercises with Duolingo-style flow —
// check → feedback → continue, wrong answers requeued once at the end.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Exercise, Pack } from "../../../shared/schemas";
import { api } from "../api";
import { stopClip } from "../audio";
import { CheckBar } from "../components/CheckBar";
import { DeleteWordsModal, type DeletableWord } from "../components/DeleteWordsModal";
import { ExerciseView, isCard, replayExercise, type Grade, type Wire } from "../components/exercises";
import { ProgressBar } from "../fx/motion";
import type { SessionResult } from "../nav";
import { useModalOpen } from "../overlays";
import type { Progress } from "../progress";
import { playSfx, preloadSfx } from "../sfx";
import { phoneticsLabel, useSettings } from "../store";
import { Complete } from "./Complete";

type Status = "active" | "correct" | "wrong";
type AttemptReply = { milestones?: string[]; xp?: number };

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
  const [results, setResults] = useState<{ total: number; correct: number; ms: number } | null>(null);
  const [combo, setCombo] = useState(0); // right answers in a row
  const [gained, setGained] = useState<{ xp: number; milestones: string[] }>({ xp: 0, milestones: [] });
  const [streak, setStreak] = useState<number | null>(null); // set when this session extended it
  const [deleting, setDeleting] = useState(false);
  const wire = useRef<Wire>({ ready: false, grade: () => ({ correct: false }) });
  const [ready, setReady] = useState(false);
  const requeued = useRef<Set<number>>(new Set());
  const stats = useRef({ answered: 0, correct: 0 });
  const startedAt = useRef(Date.now());
  const streakBefore = useRef<number | null>(null);
  const lastPost = useRef<Promise<void>>(Promise.resolve());
  const phonetics = useSettings((s) => s.phonetics);
  const cyclePhonetics = useSettings((s) => s.cyclePhonetics);
  const modalOpen = useModalOpen();

  useEffect(() => preloadSfx(), []);
  // Leaving a lesson mid-clip shouldn't leave audio playing over the next screen.
  useEffect(() => stopClip, []);
  // The streak as it stood coming in, to tell at the end whether this session extended it.
  useEffect(() => {
    api<Progress>("/api/progress")
      .then((p) => (streakBefore.current = p.streak))
      .catch(() => {});
  }, []);
  const words = useMemo(() => lanternWords(exercises), [exercises]);

  /** Record an answer; what it earned (XP, splits) is shown when the session ends. */
  function post(body: Record<string, unknown>) {
    lastPost.current = api<AttemptReply>("/api/attempts", { method: "POST", body: JSON.stringify({ packId, ...body }) })
      .then((r) => {
        const fresh = r.milestones ?? [];
        if (!r.xp && fresh.length === 0) return;
        setGained((g) => ({ xp: g.xp + (r.xp ?? 0), milestones: [...g.milestones, ...fresh.filter((k) => !g.milestones.includes(k))] }));
      })
      .catch(() => {});
  }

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
    setCombo((c) => (g.correct ? c + 1 : 0));
    playSfx(g.correct ? "correct" : "wrong");
    if (!card) {
      stats.current.answered++;
      if (g.correct) stats.current.correct++;
    }
    post({
      exerciseId: exercise.id,
      exerciseType: exercise.type,
      itemIds: exercise.itemIds,
      correct: g.correct,
      detail: g.detail,
    });
  }

  function advance(nextQueue: number[]) {
    if (pos + 1 >= nextQueue.length) {
      playSfx("complete");
      const ms = Date.now() - startedAt.current;
      setResults({ total: stats.current.answered, correct: stats.current.correct, ms });
      onComplete?.({ total: stats.current.answered, correct: stats.current.correct, ms });
      // Once the last answer is recorded, see whether today's work extended the streak.
      void lastPost.current
        .then(() => api<Progress>("/api/progress"))
        .then((p) => {
          if (streakBefore.current !== null && p.streak > streakBefore.current) setStreak(p.streak);
        })
        .catch(() => {});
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
      post({
        exerciseId: exercise.id,
        exerciseType: exercise.type,
        itemIds: exercise.itemIds,
        correct: true,
        detail: { card: true },
      });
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
    setCombo(0);
    playSfx("wrong");
    stats.current.answered++;
    post({
      exerciseId: exercise.id,
      exerciseType: exercise.type,
      itemIds: exercise.itemIds,
      correct: false,
      detail: forced.detail,
    });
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
    return (
      <Complete
        summary={{ ...results, xp: gained.xp, milestones: gained.milestones, streak, words }}
        onExit={onExit}
      />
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
        <ProgressBar value={progress} hot={combo >= 5} />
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
        <div key={`${exIdx}-${nonce}`} className="fx-enter">
          <ExerciseView exercise={exercise} status={status} onWire={onWire} />
        </div>
      </main>
      <CheckBar
        status={status}
        ready={ready}
        card={card}
        correctAnswer={grade?.correctAnswer}
        combo={combo}
        turn={stats.current.answered}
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

/** Words to write on the lanterns at the end: the session's own, short ones first, each once. */
function lanternWords(exercises: Exercise[]): string[] {
  const seen = new Set<string>();
  for (const e of exercises) for (const w of exerciseWords(e)) seen.add(w.t);
  const fits = [...seen].filter((t) => [...t].length <= 2 && [...t].every((c) => HAN_RE.test(c)));
  return fits.slice(0, 18);
}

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
