// 部首 Radicals — the path (214 radicals in the order that unlocks the most
// characters, six to a set) and a browser for all of them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nextMilestone } from "../../../../shared/milestones";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { loadOverview, loadPack, stateClass, type Learned, type Overview, type PathSet, type RadicalRow } from "./api";
import { Detail } from "./Detail";
import { Primer } from "./Primer";

const PRIMER_KEY = "lac.radicals.primer";
const SPLITS = [30, 60, 120, 214];
type Tab = "path" | "all";

export function RadicalsScreen({ nav }: ScreenProps) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("path");
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [primer, setPrimer] = useState(() => localStorage.getItem(PRIMER_KEY) !== "1");
  const root = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);

  const refresh = useCallback(() => {
    loadOverview()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch(() => setError("Could not load the radicals."));
  }, []);
  useEffect(refresh, [refresh]);

  const start = useCallback(
    async (key: string, query: string) => {
      if (busy) return;
      setBusy(key);
      setError(null);
      try {
        const res = await loadPack(query);
        if (res.pack) nav.play(res.pack, { onClose: refresh });
        else setError("Nothing to practise yet — learn a set first.");
      } catch {
        setError("Could not build that drill.");
      } finally {
        setBusy(null);
      }
    },
    [busy, nav, refresh],
  );

  const byN = useMemo(() => new Map((data?.radicals ?? []).map((r) => [r.n, r])), [data]);
  const kangxi = useMemo(() => [...(data?.radicals ?? [])].sort((a, b) => a.n - b.n), [data]);
  // The set to do next: the first with a radical not met yet, else the first not fully known.
  const next = useMemo(() => {
    if (!data) return null;
    const has = (s: PathSet, test: (r: RadicalRow) => boolean) => s.radicals.some((n) => test(byN.get(n)!));
    return data.sets.find((s) => has(s, (r) => r.state === 0)) ?? data.sets.find((s) => has(s, (r) => r.state < 2)) ?? null;
  }, [data, byN]);

  const openDetail = useCallback((n: number) => {
    setOpen((was) => {
      if (was === null) listScroll.current = window.scrollY;
      return n;
    });
    window.scrollTo(0, 0);
  }, []);
  const closeDetail = useCallback(() => {
    setOpen(null);
    refresh();
    requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
  }, [refresh]);

  // Enter starts the next set (not while a session or the detail view is up).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Enter" || open !== null || tab !== "path" || !next) return;
      if (!root.current || root.current.offsetParent === null) return; // hidden under the player
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      void start(`learn-${next.index}`, `set=${next.index}`);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, tab, next, start]);

  if (open !== null && data) {
    return (
      <div ref={root}>
        <Detail
          n={open}
          rows={kangxi}
          nav={nav}
          busy={busy !== null}
          onBack={closeDetail}
          onOpen={openDetail}
          onDrill={(n) => void start(`one-${n}`, `n=${n}`)}
        />
      </div>
    );
  }

  return (
    <div ref={root}>
      <Screen>
        <ScreenHeader
          title="部首 Radicals"
          onBack={nav.home}
          right={
            !primer && (
              <button
                aria-label="What is a radical?"
                onClick={() => {
                  setPrimer(true);
                  setTab("path");
                  window.scrollTo(0, 0);
                }}
                className="rounded-xl border-2 border-line bg-panel px-3 py-1 text-sm font-bold text-muted"
              >
                ?
              </button>
            )
          }
        />
        {error && <p className="mb-4 rounded-xl bg-redsoft px-4 py-3 text-sm">{error}</p>}
        {!data ? (
          !error && <p className="text-muted">…</p>
        ) : (
          <>
            <Summary data={data} />
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-panel p-1 text-sm font-extrabold uppercase tracking-wide">
              {(["path", "all"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-xl px-3 py-2 ${tab === t ? "bg-panel2 text-ink" : "text-muted"}`}
                >
                  {t === "path" ? "Path" : "All 214"}
                </button>
              ))}
            </div>
            {tab === "path" ? (
              <>
                {primer && (
                  <Primer
                    examples={data.primer}
                    onClose={() => {
                      localStorage.setItem(PRIMER_KEY, "1");
                      setPrimer(false);
                    }}
                  />
                )}
                <div className="mb-6 flex flex-col gap-2.5">
                  {next && (
                    <button
                      disabled={busy !== null}
                      onClick={() => void start(`learn-${next.index}`, `set=${next.index}`)}
                      className="btn3d rounded-2xl border-greenedge bg-green px-4 py-3.5 text-left text-bg"
                    >
                      <span className="block text-sm font-extrabold uppercase tracking-wide">
                        {busy === `learn-${next.index}` ? "Building…" : `Learn set ${next.index + 1}`}
                      </span>
                      <span className="block text-2xl font-bold tracking-widest">
                        {next.radicals.map((n) => byN.get(n)!.c).join(" ")}
                      </span>
                    </button>
                  )}
                  {data.met > 0 && (
                    <button
                      disabled={busy !== null}
                      onClick={() => void start("practice", "practice=1")}
                      className="btn3d rounded-2xl border-2 border-b-4 border-blue/60 bg-bluesoft px-4 py-3 text-left"
                    >
                      <span className="block text-sm font-extrabold uppercase tracking-wide">
                        {busy === "practice" ? "Building…" : "Practice what you have met"}
                      </span>
                      <span className="block text-sm text-muted">
                        {data.due > 0 ? `${data.due} due · ` : ""}
                        {data.met} met · due and missed ones first
                      </span>
                    </button>
                  )}
                </div>
                <div className="flex flex-col gap-2.5">
                  {data.sets.map((s) => (
                    <SetRow
                      key={s.index}
                      set={s}
                      prev={data.sets[s.index - 1]?.cumulative ?? 0}
                      total={data.chars}
                      byN={byN}
                      current={next?.index === s.index}
                      busy={busy}
                      onOpen={openDetail}
                      onLearn={() => void start(`learn-${s.index}`, `set=${s.index}`)}
                      onQuiz={() => void start(`quiz-${s.index}`, `set=${s.index}&cards=0`)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <Browser rows={kangxi} onOpen={openDetail} />
            )}
          </>
        )}
      </Screen>
    </div>
  );
}

/** Known count against the Home splits, and how much of the app's characters that covers. */
function Summary({ data }: { data: Overview }) {
  const split = nextMilestone("radical", data.known);
  const pct = data.chars > 0 ? Math.round((100 * data.covered) / data.chars) : 0;
  return (
    <section className="mb-5 rounded-2xl border-2 border-line bg-panel p-4">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="text-4xl font-extrabold leading-none">
          {data.known}
          <span className="text-lg font-bold text-muted"> / 214 known</span>
        </div>
        <div className="text-right text-sm leading-tight text-muted">
          <span className="text-lg font-extrabold text-gold">{pct}%</span> of {data.chars.toLocaleString()}
          <br />
          characters filed under them
        </div>
      </div>
      <div className="relative h-2.5 rounded-full bg-panel2">
        <div
          className="h-full rounded-full bg-green transition-[width] duration-300"
          style={{ width: `${(100 * data.known) / 214}%` }}
        />
        {SPLITS.slice(0, -1).map((n) => (
          <span key={n} className="absolute top-0 h-full w-0.5 bg-bg" style={{ left: `${(100 * n) / 214}%` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>
          {split ? `Next split: ${split.n} radicals · ${split.n - data.known} to go` : "All 214 — every split reached"}
        </span>
        {data.met > data.known && <span>{data.met - data.known} still learning</span>}
      </div>
    </section>
  );
}

function SetRow({
  set,
  prev,
  total,
  byN,
  current,
  busy,
  onOpen,
  onLearn,
  onQuiz,
}: {
  set: PathSet;
  prev: number;
  total: number;
  byN: Map<number, RadicalRow>;
  current: boolean;
  busy: string | null;
  onOpen: (n: number) => void;
  onLearn: () => void;
  onQuiz: () => void;
}) {
  const rows = set.radicals.map((n) => byN.get(n)!);
  const done = rows.every((r) => r.state === 2);
  const started = rows.some((r) => r.state > 0);
  const pct = (n: number) => (total > 0 ? Math.round((100 * n) / total) : 0);
  return (
    <section className={`rounded-2xl border-2 p-3 ${current ? "border-green/70 bg-panel" : "border-line bg-panel"}`}>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="flex-1 text-sm font-extrabold">
          Set {set.index + 1} {done && <span className="text-green">✓</span>}
          <span className="ml-2 font-normal text-muted">
            {set.chars > 0 ? `${set.chars} characters · ${pct(prev)}→${pct(set.cumulative)}%` : "rare — none in the app yet"}
          </span>
        </h2>
        <button
          disabled={busy !== null}
          onClick={onQuiz}
          title="Drills only, no cards — test out of this set"
          className="rounded-lg border-2 border-line px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-muted disabled:opacity-50"
        >
          {busy === `quiz-${set.index}` ? "…" : "Quiz"}
        </button>
        <button
          disabled={busy !== null}
          onClick={onLearn}
          className={`rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide disabled:opacity-50 ${
            current ? "border-green bg-green text-bg" : "border-line text-ink"
          }`}
        >
          {busy === `learn-${set.index}` ? "…" : started ? "Again" : "Learn"}
        </button>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {rows.map((r) => (
          <RadicalTile key={r.n} r={r} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function RadicalTile({ r, onOpen, number = false }: { r: RadicalRow; onOpen: (n: number) => void; number?: boolean }) {
  return (
    <button
      onClick={() => onOpen(r.n)}
      title={`${r.c} ${r.meaning}`}
      className={`relative flex min-w-0 flex-col items-center rounded-xl border-2 px-0.5 pb-1 pt-1.5 ${stateClass(r.state)}`}
    >
      {number && <span className="absolute left-1 top-0.5 text-[9px] leading-none text-muted">{r.n}</span>}
      {r.due && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-blue" title="Due" />}
      <span className="text-2xl font-semibold leading-none">{r.c}</span>
      <span className="mt-1 w-full truncate text-center text-[10px] leading-tight text-muted">{r.meaning}</span>
    </button>
  );
}

const STATE_FILTERS: Array<{ key: "all" | Learned; label: string }> = [
  { key: "all", label: "All" },
  { key: 0, label: "New" },
  { key: 1, label: "Learning" },
  { key: 2, label: "Known" },
];

/** All 214 in Kangxi order: filter by stroke count and by learned state. */
function Browser({ rows, onOpen }: { rows: RadicalRow[]; onOpen: (n: number) => void }) {
  const [strokes, setStrokes] = useState<number | null>(null);
  const [state, setState] = useState<"all" | Learned>("all");
  const counts = useMemo(() => [...new Set(rows.map((r) => r.strokes ?? 0))].sort((a, b) => a - b), [rows]);
  const shown = rows.filter((r) => (strokes === null || r.strokes === strokes) && (state === "all" || r.state === state));
  const groups = useMemo(() => {
    const by = new Map<number, RadicalRow[]>();
    for (const r of shown) by.set(r.strokes ?? 0, [...(by.get(r.strokes ?? 0) ?? []), r]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]);
  }, [shown]);
  const chip = (on: boolean) =>
    `shrink-0 rounded-lg border-2 px-2.5 py-1 text-sm font-bold ${on ? "border-blue bg-bluesoft text-ink" : "border-line bg-panel text-muted"}`;
  return (
    <>
      <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="shrink-0 pr-1 text-xs font-bold uppercase tracking-wide text-muted">Strokes</span>
        <button className={chip(strokes === null)} onClick={() => setStrokes(null)}>
          All
        </button>
        {counts.map((n) => (
          <button key={n} className={chip(strokes === n)} onClick={() => setStrokes(strokes === n ? null : n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="mb-4 flex items-center gap-1.5">
        {STATE_FILTERS.map((f) => (
          <button key={f.label} className={chip(state === f.key)} onClick={() => setState(f.key)}>
            {f.label}
            <span className="ml-1 font-normal opacity-70">
              {f.key === "all" ? rows.length : rows.filter((r) => r.state === f.key).length}
            </span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="text-muted">None.</p>}
      {groups.map(([n, list]) => (
        <div key={n} className="mb-4">
          <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            {n} stroke{n === 1 ? "" : "s"} · {list.length}
          </div>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
            {list.map((r) => (
              <RadicalTile key={r.n} r={r} onOpen={onOpen} number />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
