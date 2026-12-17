// The zhuyin sprint: 60 seconds of reading and typing, answers graded the
// moment they are given. Runs its own loop and posts the whole run once; a
// pass unlocks zhuyin-only readings across the app.
import { useEffect, useRef, useState } from "react";
import type { Exercise } from "../../../../shared/schemas";
import { bufferBackspace, bufferInput, bufferText, checkZhuyin, emptyBuffer, splitZhuyin } from "../../../../shared/zhuyin";
import { Face } from "../../components/exercises/Pick";
import { Flame, Lantern } from "../../fx/Lantern";
import { Burst, LanternSky } from "../../fx/motion";
import { Reading } from "../../reading";
import { playSfx, preloadSfx } from "../../sfx";
import { useSettings } from "../../store";
import { loadSprint, postSprint, type SprintAnswer, type SprintResult } from "./api";
import { ZhuyinKeyboard, ZhuyinSlots } from "./Keyboard";

type Phase = "loading" | "running" | "saving" | "result" | "error";
type Flash = { ok: boolean; chosen?: number };
type Rules = { seconds: number; passCorrect: number; maxWrong: number };
/** Written on the lanterns the first time the sprint is passed. */
const SYMBOLS = [..."ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖ"];

export function Sprint({ rules, onExit }: { rules: Rules; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [deck, setDeck] = useState<Exercise[]>([]);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(rules.seconds * 1000);
  const [score, setScore] = useState({ correct: 0, wrong: 0, combo: 0 });
  const [flash, setFlash] = useState<Flash | null>(null);
  const [buffer, setBuffer] = useState(emptyBuffer);
  const [result, setResult] = useState<(SprintResult & { saved: boolean }) | null>(null);
  const run = useRef({ start: 0, qStart: 0, answers: [] as SprintAnswer[], combo: 0, maxCombo: 0, over: true, timer: 0 });
  const total = rules.seconds * 1000;

  const q = deck.length > 0 ? deck[idx % deck.length] : undefined;
  const target = q?.type === "zhuyin_type" ? splitZhuyin(q.answer) : [];

  async function begin() {
    setPhase("loading");
    try {
      const res = await loadSprint();
      if (res.empty || res.questions.length === 0) throw new Error("empty");
      setDeck(res.questions);
      setIdx(0);
      setScore({ correct: 0, wrong: 0, combo: 0 });
      setFlash(null);
      setBuffer(emptyBuffer());
      setLeft(total);
      setResult(null);
      const now = performance.now();
      run.current = { start: now, qStart: now, answers: [], combo: 0, maxCombo: 0, over: false, timer: 0 };
      setPhase("running");
    } catch {
      setPhase("error");
    }
  }

  useEffect(() => {
    preloadSfx();
    void begin();
    return () => {
      run.current.over = true;
      window.clearTimeout(run.current.timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The clock. It does not stop for feedback: this is a sprint.
  useEffect(() => {
    if (phase !== "running") return;
    const tick = window.setInterval(() => {
      const remaining = total - (performance.now() - run.current.start);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) void finish();
    }, 100);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  async function finish() {
    const r = run.current;
    if (r.over) return;
    r.over = true;
    window.clearTimeout(r.timer);
    setPhase("saving");
    playSfx("complete");
    const correct = r.answers.filter((a) => a.correct).length;
    const wrong = r.answers.length - correct;
    try {
      const res = await postSprint(total, r.maxCombo, r.answers);
      if (res.unlocked && !useSettings.getState().zhuyinUnlocked) useSettings.getState().unlockZhuyin();
      setResult({ ...res, saved: true });
    } catch {
      const passed = correct >= rules.passCorrect && wrong <= rules.maxWrong;
      setResult({ correct, wrong, answered: r.answers.length, passed, unlocked: false, newlyUnlocked: false, best: correct, saved: false });
    }
    setPhase("result");
  }

  function answer(ok: boolean, chosen?: number) {
    const r = run.current;
    if (!q || flash || r.over) return;
    const now = performance.now();
    r.answers.push({ id: q.id, type: q.type, itemIds: q.itemIds, correct: ok, ms: Math.round(now - r.qStart), syllables: Math.max(1, target.length) });
    r.combo = ok ? r.combo + 1 : 0;
    r.maxCombo = Math.max(r.maxCombo, r.combo);
    setScore((s) => ({ correct: s.correct + (ok ? 1 : 0), wrong: s.wrong + (ok ? 0 : 1), combo: r.combo }));
    setFlash({ ok, chosen });
    playSfx(ok ? "correct" : "wrong");
    // A miss stays up long enough to read the right answer.
    r.timer = window.setTimeout(
      () => {
        if (r.over) return;
        setFlash(null);
        setBuffer(emptyBuffer());
        setIdx((i) => i + 1);
        r.qStart = performance.now();
      },
      ok ? 220 : q.type === "zhuyin_type" ? 1300 : 900,
    );
  }

  function typeKey(input: string) {
    if (!q || q.type !== "zhuyin_type" || flash) return;
    const next = bufferInput(buffer, input, target.length);
    setBuffer(next);
    // The tone key of the last syllable sends the answer.
    if (next.done.length === target.length) answer(checkZhuyin(bufferText(next), q.answer).correct);
  }

  // Keys: 1–4 pick an option; Escape leaves; Enter on the result goes again.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") return onExit();
      if (phase === "result" && e.key === "Enter") return result?.passed ? onExit() : void begin();
      if (phase !== "running" || !q || q.type !== "pick" || flash) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= q.options.length) {
        e.preventDefault();
        answer(n - 1 === q.answer, n - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (phase === "loading" || phase === "saving") {
    return <div className="flex min-h-dvh items-center justify-center text-muted">{phase === "saving" ? "Saving…" : "…"}</div>;
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-red">Couldn't build the sprint.</p>
        <button onClick={onExit} className="btn3d rounded-2xl border-2 border-b-4 border-line bg-panel px-8 py-3 font-extrabold">
          Back
        </button>
      </div>
    );
  }

  if (phase === "result" && result) {
    const short = Math.max(0, rules.passCorrect - result.correct);
    return (
      <div className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center p-6 text-center">
        {result.passed && (
          <div className="pointer-events-none fixed inset-0 -z-10">
            <LanternSky count={result.newlyUnlocked ? 18 : 10} texts={result.newlyUnlocked ? SYMBOLS : undefined} />
          </div>
        )}
        <div className={`relative mb-2 ${result.passed ? "fx-ascend" : "fx-land"}`}>
          {result.passed && <Burst n={18} spread={110} delay={900} />}
          <Lantern mood={result.passed ? "cheer" : "idle"} size={132} />
        </div>
        <h1 className="fx-land text-4xl font-extrabold" style={{ animationDelay: result.passed ? "600ms" : "120ms" }}>
          <span className="text-green">{result.correct}</span> right
          <span className="text-muted"> · </span>
          <span className={result.wrong > rules.maxWrong ? "text-red" : ""}>{result.wrong}</span> wrong
        </h1>
        <p className="mt-3 text-lg">
          {result.passed
            ? result.newlyUnlocked
              ? "Passed. Readings now show ㄅㄆㄇ alone, everywhere — the reading button on Home switches back."
              : "Passed again."
            : short > 0
              ? `${short} more right to pass (${rules.passCorrect} right, at most ${rules.maxWrong} wrong).`
              : `Fast enough — too many misses. At most ${rules.maxWrong} wrong to pass.`}
        </p>
        <p className="mt-1 text-sm text-muted">
          Best {Math.max(result.best, result.correct)} · longest streak {run.current.maxCombo}
          {result.saved ? "" : " · not saved (offline?)"}
        </p>
        <div className="mt-8 flex w-full gap-3">
          <button
            onClick={() => void begin()}
            className={`btn3d flex-1 rounded-2xl px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide ${
              result.passed ? "border-2 border-b-4 border-line bg-panel" : "border-b-amber-700 bg-gold text-bg"
            }`}
          >
            Again
          </button>
          <button
            onClick={onExit}
            className={`btn3d flex-1 rounded-2xl px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide ${
              result.passed ? "border-greenedge bg-green text-bg" : "border-2 border-b-4 border-line bg-panel"
            }`}
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  if (!q) return null;
  const secs = Math.ceil(left / 1000);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 pb-4 pt-5">
      <header className="mb-4 flex items-center gap-3">
        <button onClick={onExit} aria-label="Quit sprint" className="text-2xl text-muted hover:text-ink">
          ✕
        </button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-panel2">
          <div
            className={`h-full rounded-full ${secs <= 10 ? "bg-red" : "bg-gold"}`}
            style={{ width: `${(100 * left) / total}%` }}
          />
        </div>
        <span className={`w-9 text-right text-lg font-extrabold tabular-nums ${secs <= 10 ? "text-red" : ""}`}>{secs}</span>
      </header>
      <div className="mb-4 flex items-center gap-3 text-sm font-bold">
        <span className="text-green">✓ {score.correct}</span>
        <span className={score.wrong > rules.maxWrong ? "text-red" : "text-muted"}>✗ {score.wrong}</span>
        {score.combo >= 3 && (
          <span key={score.combo} className="fx-count-pop flex items-center gap-1 text-gold">
            <Flame size={16} /> {score.combo}
          </span>
        )}
        <span className="ml-auto text-xs font-normal text-muted">
          pass: {rules.passCorrect} right, ≤ {rules.maxWrong} wrong
        </span>
      </div>

      {q.type === "pick" ? (
        <div key={idx}>
          <h2 className="mb-3 text-base font-bold text-muted">{q.prompt}</h2>
          {q.stem && (
            <div className="mb-5">
              <Face face={q.stem} big />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {q.options.map((opt, i) => {
              const right = flash && i === q.answer;
              const wrongPick = flash && flash.chosen === i && i !== q.answer;
              return (
                <button
                  key={i}
                  disabled={!!flash}
                  onClick={() => answer(i === q.answer, i)}
                  className={`btn3d relative flex min-h-16 items-center justify-center rounded-xl border-2 border-b-4 px-3 py-3 disabled:opacity-100 ${
                    right ? "fx-pop border-green bg-greensoft" : wrongPick ? "shake border-red bg-redsoft" : "border-line bg-panel"
                  }`}
                >
                  <span className="absolute left-2 top-1 hidden text-xs text-muted sm:block">{i + 1}</span>
                  <Face face={opt} />
                </button>
              );
            })}
          </div>
        </div>
      ) : q.type === "zhuyin_type" ? (
        <div key={idx} className="flex flex-1 flex-col">
          <h2 className="mb-3 text-base font-bold text-muted">Type it in zhuyin</h2>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
            {q.word.p && <Reading token={{ t: q.word.t, p: q.word.p }} mode="pinyin" className="text-3xl font-bold" />}
            {q.word.g && <span className="text-muted">{q.word.g}</span>}
          </div>
          <div className="mb-4">
            <ZhuyinSlots
              count={target.length}
              buffer={buffer}
              heads={[...q.word.t].length === target.length ? [...q.word.t] : undefined}
              result={flash ? checkZhuyin(bufferText(buffer), q.answer).syllables : null}
            />
          </div>
          <div className="mt-auto">
            <ZhuyinKeyboard onInput={typeKey} onBackspace={() => !flash && setBuffer(bufferBackspace)} disabled={!!flash} />
            <button
              onClick={() => answer(false)}
              disabled={!!flash}
              className="mt-2 w-full rounded-xl py-2 text-sm font-bold uppercase tracking-wide text-muted hover:text-ink"
            >
              Skip — counts as a miss
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
