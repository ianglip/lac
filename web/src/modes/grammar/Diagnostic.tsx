// The diagnostic run: one quick question at a time, one tap to answer.
// diagnostic.ts decides what to ask and when to stop; this only shows it.
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api";
import { ExerciseView, type Grade, type Wire } from "../../components/exercises";
import { playSfx, preloadSfx } from "../../sfx";
import { phoneticsLabel, useSettings } from "../../store";
import { LIMITS, nextQuestion, tally, verdicts, type Answer, type DiagPoint, type Verdicts } from "./diagnostic";
import type { DiagBank, Overview } from "./types";

type Phase = "active" | "correct" | "wrong" | "saving" | "failed";
/** How long a right answer stays on screen before the next question. */
const NEXT_AFTER_MS = 550;

const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function Diagnostic({
  bank,
  fresh,
  onDone,
  onQuit,
}: {
  bank: DiagBank;
  /** Ask everything again instead of only what earlier runs left untested. */
  fresh: boolean;
  onDone: (overview: Overview, run: { asked: number; verdicts: Verdicts }) => void;
  onQuit: () => void;
}) {
  const prior = useMemo<Verdicts>(() => (fresh ? {} : (bank.prior ?? {})), [bank, fresh]);
  const all = useMemo<DiagPoint[]>(
    () => bank.points.map((p) => ({ key: p.key, n: p.n, stage: p.stage, duo: p.duo, probes: p.probes.length })),
    [bank],
  );
  // A later run only asks what earlier runs did not.
  const askable = useMemo(() => all.filter((p) => !prior[p.key]?.tested), [all, prior]);
  const byKey = useMemo(() => new Map(bank.points.map((p) => [p.key, p])), [bank]);

  const [answers, setAnswers] = useState<Answer[]>([]);
  const [phase, setPhase] = useState<Phase>("active");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const wire = useRef<Wire>({ ready: false, grade: () => ({ correct: false }) });
  /** The answer just given, held while its feedback is on screen. */
  const pending = useRef<Answer | null>(null);
  const phonetics = useSettings((s) => s.phonetics);
  const cyclePhonetics = useSettings((s) => s.cyclePhonetics);

  useEffect(() => preloadSfx(), []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const elapsed = now - startedAt.current;
  // The question on screen: fixed by the answers so far, not by the clock ticking.
  const question = useMemo(
    () => nextQuestion(askable, answers, Date.now() - startedAt.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [askable, answers],
  );
  const point = question ? byKey.get(question.key) : undefined;
  const exercise = point && question ? point.probes[question.probe] : undefined;

  useEffect(() => {
    shownAt.current = Date.now();
  }, [question?.key, question?.probe]);

  async function save(final: Answer[]) {
    setPhase("saving");
    const result = verdicts(all, final, prior);
    try {
      const overview = await api<Overview>("/api/grammar/diagnostic", {
        method: "POST",
        body: JSON.stringify({
          answers: final.map((a) => ({ ...a, type: byKey.get(a.key)?.probes[a.probe]?.type })),
          verdicts: result,
          seconds: Math.round((Date.now() - startedAt.current) / 1000),
        }),
      });
      playSfx("complete");
      onDone(overview, { asked: final.length, verdicts: result });
    } catch {
      setPhase("failed");
    }
  }

  // Nothing left to ask: save the run.
  useEffect(() => {
    if (phase === "active" && !question) void save(answers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, phase]);

  function settle(correct: boolean, idk: boolean) {
    if (phase !== "active" || !question) return;
    const g = wire.current.grade();
    setGrade({ ...g, correct });
    setPhase(correct ? "correct" : "wrong");
    playSfx(correct ? "correct" : "wrong");
    pending.current = { key: question.key, probe: question.probe, correct, ...(idk ? { idk: true } : {}), ms: Date.now() - shownAt.current };
  }

  function advance() {
    const a = pending.current;
    if (!a) return;
    pending.current = null;
    setGrade(null);
    setPhase("active");
    setAnswers((prev) => [...prev, a]);
  }

  // A right answer moves on by itself; a wrong one waits so the answer can be read.
  useEffect(() => {
    if (phase !== "correct") return;
    const t = setTimeout(advance, NEXT_AFTER_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function onWire(w: Wire) {
    wire.current = w;
    // One tap answers: these are all single-choice questions.
    if (w.ready && phase === "active") settle(w.grade().correct, false);
  }

  function stop() {
    const done = pending.current ? [...answers, pending.current] : answers;
    pending.current = null;
    if (done.length === 0) onQuit();
    else void save(done);
  }

  // Keyboard: 1–6 pick an option, 0 = I don't know, Enter = continue.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (phase === "wrong" || phase === "correct") advance();
      } else if (phase === "active" && /^[1-9]$/.test(e.key)) {
        document.querySelector<HTMLButtonElement>(`[data-tile="${e.key}"]:not(:disabled)`)?.click();
      } else if (phase === "active" && e.key === "0") {
        settle(false, true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (phase === "saving" || phase === "failed" || !exercise || !point) {
    const so = tally(verdicts(all, answers, prior));
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        {phase === "failed" ? (
          <>
            <p className="text-lg text-red">Couldn't save the result.</p>
            <button onClick={() => void save(answers)} className="btn3d rounded-2xl border-greenedge bg-green px-8 py-3 font-extrabold uppercase tracking-wide text-bg">
              Try again
            </button>
            <button onClick={onQuit} className="text-sm text-muted underline">
              Discard this run
            </button>
          </>
        ) : (
          <p className="text-muted">
            Saving… {so.solid} solid · {so.shaky} shaky · {so.missing} missing
          </p>
        )}
      </div>
    );
  }

  const progress = Math.min(1, Math.max(answers.length / LIMITS.maxQuestions, elapsed / LIMITS.maxMs));
  const status = phase === "correct" ? "correct" : phase === "wrong" ? "wrong" : "active";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-5 pb-2 pt-5">
        <button onClick={stop} aria-label="Stop and save" title="Stop here and save" className="text-2xl text-muted hover:text-ink">
          ✕
        </button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-panel2">
          <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <span className="w-12 text-right text-sm font-bold tabular-nums text-muted" title="Time left">
          {clock(LIMITS.maxMs - elapsed)}
        </span>
        <button onClick={cyclePhonetics} className="rounded-xl border-2 border-line bg-panel px-2.5 py-1 text-sm font-bold">
          {phoneticsLabel(phonetics)}
        </button>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <ExerciseView key={`${question!.key}-${question!.probe}-${answers.length}`} exercise={exercise} status={status} onWire={onWire} />
      </main>
      <div
        className={`shrink-0 border-t-2 border-line ${phase === "correct" ? "bg-greensoft" : phase === "wrong" ? "bg-redsoft" : "bg-bg"}`}
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-5 py-4">
          {phase === "active" ? (
            <button
              onClick={() => settle(false, true)}
              title="Key: 0"
              className="btn3d w-full rounded-2xl border-2 border-b-4 border-line bg-panel px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-muted hover:text-ink"
            >
              I don't know
            </button>
          ) : (
            <>
              <div className="rise">
                {phase === "correct" ? (
                  <p className="text-xl font-extrabold text-green">Right.</p>
                ) : (
                  <>
                    <p className="text-sm font-bold text-muted">{point.title}</p>
                    {grade?.correctAnswer && (
                      <p className="mt-1 text-lg leading-snug">
                        <span className="text-muted">Answer: </span>
                        <span className="font-semibold">{grade.correctAnswer}</span>
                      </p>
                    )}
                  </>
                )}
              </div>
              {phase === "wrong" && (
                <button
                  onClick={advance}
                  className="btn3d w-full rounded-2xl border-rededge bg-red px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-white"
                >
                  Continue
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
