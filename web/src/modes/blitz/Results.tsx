// After a round: the score against the personal bests, what was met and
// missed, and the splits board. "Again" is one key away.
import {
  type Bests,
  type BlitzWord,
  type FinishResult,
  ROUND_SECONDS,
  type RoundSeconds,
} from "../../../../shared/blitz";
import { MILESTONES } from "../../../../shared/milestones";
import { Lantern } from "../../fx/Lantern";
import { Burst, LanternSky } from "../../fx/motion";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import type { LocalRun } from "./Game";
import { SplitsBoard } from "./Splits";

export type SaveState = "saving" | "saved" | "failed";

export function Results({
  seconds,
  run,
  result,
  save,
  missed,
  bests,
  canAgain,
  onAgain,
  onRetry,
  onHome,
}: {
  seconds: RoundSeconds;
  run: LocalRun;
  result: FinishResult | null;
  save: SaveState;
  missed: BlitzWord[];
  /** Bests as they stood before this run, until the saved result brings the new ones. */
  bests: Bests;
  canAgain: boolean;
  onAgain: (seconds: RoundSeconds) => void;
  onRetry: () => void;
  onHome: () => void;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const score = result ?? run.score;
  const accuracy = score.answered > 0 ? Math.round((score.correct / score.answered) * 100) : 0;
  const table = result?.bests ?? bests;
  const firstRun = result !== null && !result.duplicate && (result.bests[seconds]?.runs ?? 0) === 1;
  const reached = (result?.milestones ?? [])
    .map((key) => MILESTONES.find((m) => m.key === key))
    .filter((m) => m !== undefined);

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 pb-40 pt-8" data-testid="blitz-results">
      {(result?.pb.score || firstRun || reached.length > 0) && (
        <div className="pointer-events-none fixed inset-0 -z-10">
          <LanternSky count={result?.pb.score ? 14 : 8} />
        </div>
      )}
      <div className="blitz-land text-center">
        <div className="text-sm font-bold uppercase tracking-widest text-muted">{seconds} s · time</div>
        <div className="relative mt-1 inline-block">
          <div className="text-7xl font-extrabold leading-none tabular-nums text-gold" data-testid="blitz-final">
            {score.score.toLocaleString()}
          </div>
          {result?.pb.score && (
            <>
              <Burst n={18} spread={120} delay={300} />
              <span className="blitz-best absolute -right-6 -top-4 rounded-lg bg-red px-2 py-0.5 text-xs font-extrabold text-white">
                NEW BEST
              </span>
              <span className="fx-peek absolute -left-12 -top-2 sm:-left-16 sm:-top-3" style={{ animationDelay: "350ms" }}>
                <Lantern mood="cheer" size={54} />
              </span>
            </>
          )}
        </div>
        <div className="mt-2 h-5 text-sm text-muted">
          {save === "saving" && "Saving…"}
          {save === "saved" && firstRun && `First ${seconds} s run — that's the score to beat.`}
          {save === "saved" && !firstRun && result && !result.pb.score && table[seconds] && (
            <>Best: {table[seconds]!.score.toLocaleString()}</>
          )}
          {save === "failed" && (
            <span className="text-red">
              Not saved — it is kept on this device.{" "}
              <button onClick={onRetry} className="font-bold underline">
                Try again
              </button>
            </span>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2">
        <Stat label="Accuracy" value={`${accuracy}%`} sub={`${score.correct}/${score.answered}`} delay={60} />
        <Stat
          label="Best combo"
          value={String(score.maxCombo)}
          sub={result?.pb.combo ? "new best" : undefined}
          hot={result?.pb.combo}
          delay={120}
        />
        <Stat
          label="Right"
          value={String(score.correct)}
          sub={result?.pb.correct ? "new best" : undefined}
          hot={result?.pb.correct}
          delay={180}
        />
        <Stat label="New words" value={String(result?.newWords ?? run.taught)} delay={240} />
      </div>

      {reached.map((m) => (
        <div
          key={m.key}
          className="blitz-land relative mt-4 rounded-2xl border-2 border-gold bg-panel px-4 py-3 text-center font-extrabold text-gold"
        >
          <Burst n={12} spread={90} delay={400} />
          🏁 Split reached: {m.label}
        </div>
      ))}

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Personal bests</h2>
        <div className="grid grid-cols-3 gap-2">
          {ROUND_SECONDS.map((s) => {
            const b = table[s];
            const here = s === seconds;
            return (
              <div
                key={s}
                className={`rounded-xl border-2 px-2 py-2.5 text-center ${
                  here ? "border-gold bg-panel" : "border-line bg-panel"
                }`}
              >
                <div className="text-xs font-bold text-muted">{s} s</div>
                <div className={`text-xl font-extrabold tabular-nums ${here && result?.pb.score ? "text-gold" : ""}`}>
                  {b ? b.score.toLocaleString() : "—"}
                </div>
                <div className="text-[11px] text-muted">{b ? `combo ${b.maxCombo} · ${b.runs} ${b.runs === 1 ? "run" : "runs"}` : "not run yet"}</div>
              </div>
            );
          })}
        </div>
      </section>

      {missed.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Missed · back next run</h2>
          <ul className="flex flex-col gap-1.5">
            {missed.slice(0, 12).map((w) => (
              <li key={w.id}>
                <button
                  onClick={() => void speak(undefined, w.t)}
                  className="flex w-full items-center gap-3 rounded-xl border-2 border-line bg-panel px-3 py-2 text-left"
                >
                  <span className="shrink-0 text-2xl font-semibold">{w.t}</span>
                  <Reading token={w} mode={phonetics} stacked={false} className="shrink-0 text-sm" />
                  <span className="min-w-0 flex-1 truncate text-sm text-muted">{w.g}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result && (
        <div className="mt-6">
          <SplitsBoard splits={result.splits} fresh={result.milestones} />
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t-2 border-line bg-bg/95 px-5 pb-5 pt-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          <button
            onClick={() => onAgain(seconds)}
            disabled={!canAgain}
            data-testid="blitz-again"
            className="btn3d rounded-2xl border-b-4 border-b-amber-700 bg-gold px-6 py-4 text-xl font-extrabold text-bg"
          >
            Again · {seconds} s <span className="hidden text-sm opacity-70 [@media(pointer:fine)]:inline">⏎</span>
          </button>
          <div className="flex items-center gap-2">
            {ROUND_SECONDS.filter((s) => s !== seconds).map((s) => (
              <button
                key={s}
                onClick={() => onAgain(s)}
                disabled={!canAgain}
                className="btn3d flex-1 rounded-xl border-2 border-b-4 border-line bg-panel px-3 py-2 text-sm font-bold"
              >
                {s} s
              </button>
            ))}
            <button
              onClick={onHome}
              className="btn3d flex-1 rounded-xl border-2 border-b-4 border-line bg-panel px-3 py-2 text-sm font-bold text-muted"
            >
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  hot,
  delay,
}: {
  label: string;
  value: string;
  sub?: string;
  hot?: boolean;
  delay: number;
}) {
  return (
    <div
      className={`blitz-land rounded-xl border-2 bg-panel px-1 py-2.5 text-center ${hot ? "border-gold" : "border-line"}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="text-2xl font-extrabold leading-tight tabular-nums">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`h-3.5 text-[10px] ${hot ? "font-bold text-gold" : "text-muted"}`}>{sub ?? ""}</div>
    </div>
  );
}
