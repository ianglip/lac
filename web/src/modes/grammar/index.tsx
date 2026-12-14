// 文法 Grammar gaps: a diagnostic that marks each of the 107 A1–A2 points
// solid / shaky / missing, gap lessons in level order for whatever is not solid,
// and the catalogue of all of them.
import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { Checklist, StatusBar, type Filter } from "./Checklist";
import { Diagnostic } from "./Diagnostic";
import { tally, type Verdicts } from "./diagnostic";
import { PointView } from "./PointView";
import type { DiagBank, LessonReply, Overview } from "./types";

type View = { name: "list" } | { name: "point"; key: string } | { name: "diagnostic"; bank: DiagBank; fresh: boolean };
type RunSummary = { asked: number; verdicts: Verdicts };

export function GrammarScreen({ nav }: ScreenProps) {
  const [data, setData] = useState<Overview | null>(null);
  const [view, setView] = useState<View>({ name: "list" });
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<RunSummary | null>(null);

  const refresh = useCallback(() => {
    api<Overview>("/api/grammar")
      .then(setData)
      .catch(() => setError("Couldn't load the grammar list."));
  }, []);
  useEffect(refresh, [refresh]);

  /** Run a request that ends in a pack to play, or in an error line. */
  async function play(path: string, body: unknown, emptyMsg: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<LessonReply>(path, { method: "POST", body: JSON.stringify(body) });
      if (res.empty || !res.pack) setError(emptyMsg);
      else {
        setLastRun(null); // the diagnostic summary is only news right after the run
        nav.play(res.pack, { onClose: refresh });
      }
    } catch {
      setError("Couldn't build that session.");
    } finally {
      setBusy(false);
    }
  }

  async function startDiagnostic(fresh: boolean) {
    setBusy(true);
    setError(null);
    try {
      const bank = await api<DiagBank>("/api/grammar/diagnostic");
      if (bank.points.length === 0) setError("The grammar notes are not in this database yet.");
      else {
        setLastRun(null);
        setView({ name: "diagnostic", bank, fresh });
        window.scrollTo(0, 0);
      }
    } catch {
      setError("Couldn't load the diagnostic.");
    } finally {
      setBusy(false);
    }
  }

  async function mark(key: string, status: "solid" | "missing") {
    setBusy(true);
    try {
      setData(await api<Overview>("/api/grammar/status", { method: "POST", body: JSON.stringify({ key, status }) }));
    } catch {
      setError("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  if (view.name === "diagnostic") {
    return (
      <Diagnostic
        bank={view.bank}
        fresh={view.fresh}
        onQuit={() => setView({ name: "list" })}
        onDone={(overview, run) => {
          setData(overview);
          setLastRun(run);
          setFilter("all");
          setView({ name: "list" });
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  if (!data) {
    return (
      <Screen>
        <ScreenHeader title="文法 Grammar gaps" onBack={nav.home} />
        <p className={error ? "text-red" : "text-muted"}>{error ?? "…"}</p>
      </Screen>
    );
  }

  const point = view.name === "point" ? data.points.find((p) => p.key === view.key) : undefined;
  if (point) {
    return (
      <Screen>
        <PointView
          point={point}
          busy={busy}
          onBack={() => setView({ name: "list" })}
          onPractise={() => void play("/api/grammar/lesson", { keys: [point.key] }, "Nothing to practise here yet.")}
          onMark={(status) => void mark(point.key, status)}
        />
        {error && <p className="mt-3 text-red">{error}</p>}
      </Screen>
    );
  }

  const { counts } = data;
  const written = data.points.some((p) => p.title);
  const gaps = counts.total - counts.solid;
  const next = data.nextGaps.map((k) => data.points.find((p) => p.key === k)).filter((p) => p !== undefined);
  const ran = lastRun ? tally(lastRun.verdicts) : null;

  return (
    <Screen>
      <ScreenHeader title="文法 Grammar gaps" onBack={nav.home} />

      <StatusBar points={data.points} className="mb-2 h-3.5" />
      <p className="mb-5 text-sm">
        <span className="font-bold text-green">{counts.solid} solid</span>
        <span className="text-muted"> · </span>
        <span className="font-bold text-gold">{counts.shaky} shaky</span>
        <span className="text-muted"> · </span>
        <span className="font-bold text-red">{counts.missing} missing</span>
        {counts.unknown > 0 && <span className="text-muted"> · {counts.unknown} untested</span>}
        <span className="text-muted"> · of {counts.total}</span>
      </p>

      {!written && <p className="mb-5 text-red">The grammar notes are not in this database yet — seed it first.</p>}

      {ran && lastRun && (
        <div className="rise mb-5 rounded-2xl border-2 border-gold/60 bg-panel px-4 py-3">
          <div className="font-extrabold text-gold">Diagnostic saved</div>
          <p className="text-sm text-muted">
            {lastRun.asked} questions · {ran.solid} solid, {ran.shaky} shaky, {ran.missing} missing
            {data.diagnostic && data.diagnostic.untested > 0
              ? ` · ${data.diagnostic.untested} of those are assumed, until a lesson or another run tests them`
              : ""}
          </p>
        </div>
      )}

      {written && (
        <div className="mb-7 flex flex-col gap-3">
          {!data.diagnostic ? (
            <>
              <button
                onClick={() => void startDiagnostic(false)}
                disabled={busy}
                className="btn3d rounded-2xl border-b-4 border-b-amber-700 bg-gold px-6 py-5 text-left text-bg"
              >
                <div className="text-2xl font-extrabold">Find my gaps</div>
                <div className="text-sm font-semibold opacity-80">
                  About 10 minutes · one tap per answer · “I don't know” beats a guess
                </div>
              </button>
              <button onClick={() => void play("/api/grammar/lesson", {}, "No gaps left.")} disabled={busy} className="py-1 text-sm text-muted underline">
                Skip the test and start from point 1
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => void play("/api/grammar/lesson", {}, "No gaps left.")}
                disabled={busy || next.length === 0}
                className="btn3d rounded-2xl border-b-4 border-greenedge bg-green px-6 py-4 text-left text-bg disabled:border-line disabled:bg-panel disabled:text-muted"
              >
                <div className="text-xl font-extrabold">{next.length ? `Fill the next ${next.length === 1 ? "gap" : `${next.length} gaps`}` : "No gaps left"}</div>
                <div className="text-sm font-semibold opacity-80">
                  {next.length ? next.map((p) => p.title).join(" · ") : "Every point is solid."}
                </div>
              </button>
              <div className="flex flex-wrap gap-2">
                {data.due > 0 && (
                  <button
                    onClick={() => void play("/api/grammar/review", {}, "Nothing due.")}
                    disabled={busy}
                    className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-4 py-2 text-sm font-bold"
                  >
                    Review · {data.due} due
                  </button>
                )}
                {data.diagnostic.untested > 0 && (
                  <button
                    onClick={() => void startDiagnostic(false)}
                    disabled={busy}
                    className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-4 py-2 text-sm font-bold"
                  >
                    Test the {data.diagnostic.untested} untested
                  </button>
                )}
                <button
                  onClick={() => void startDiagnostic(true)}
                  disabled={busy}
                  className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-4 py-2 text-sm font-bold text-muted"
                >
                  Retake the test
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {error && <p className="mb-4 text-red">{error}</p>}

      <div className="mb-4 flex gap-2">
        {(
          [
            ["all", `All ${counts.total}`],
            ["gaps", `Gaps ${gaps}`],
            ["solid", `Solid ${counts.solid}`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full border-2 px-3.5 py-1 text-sm font-bold ${
              filter === key ? "border-blue bg-bluesoft text-ink" : "border-line bg-panel text-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <Checklist
        points={data.points}
        filter={filter}
        onOpen={(key) => {
          setError(null);
          setView({ name: "point", key });
          window.scrollTo(0, 0);
        }}
      />
    </Screen>
  );
}
