// 甲骨文 Origins — characters next to their oracle-bone forms.
// Path: oracle-form characters in sets of six, pictures → combined pictures →
// meaning + sound, commonest first. Explore: any character in full.
import { useCallback, useEffect, useRef, useState } from "react";
import { AncientGlyph } from "../../components/Glyph";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { getDrill, getPath, getSet, markDone, type PathData, type PathSet, type PathStage, type StageKey } from "./api";
import { CharPage, Search } from "./Explorer";

type Tab = "path" | "explore";

export function OriginsScreen({ nav, char }: ScreenProps & { char?: string }) {
  const [tab, setTab] = useState<Tab>(char ? "explore" : "path");
  const [stack, setStack] = useState<string[]>(char ? [char] : []); // characters opened, newest last
  const [path, setPath] = useState<PathData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // The screen stays mounted (hidden) under a running session: no shortcuts then.
  const visible = useCallback(() => !!root.current && root.current.offsetParent !== null, []);

  const load = useCallback(() => {
    getPath()
      .then((p) => (setPath(p), setError(null)))
      .catch(() => setError("Couldn't load the path."));
  }, []);
  useEffect(load, [load]);

  const open = useCallback((c: string) => {
    setTab("explore");
    setStack((s) => (s[s.length - 1] === c ? s : [...s, c]));
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => {
    if (stack.length > 0) {
      setStack((s) => s.slice(0, -1));
      window.scrollTo(0, 0);
    } else nav.home();
  }, [stack.length, nav]);

  const startSet = useCallback(
    async (id: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const res = await getSet(id);
        if (!res.pack) return setError("Nothing left to learn in that set.");
        nav.play(res.pack, {
          onComplete: () => void markDone(id).then(load, () => {}),
          onClose: load,
        });
      } catch {
        setError("Couldn't build that set.");
      } finally {
        setBusy(false);
      }
    },
    [busy, nav, load],
  );

  const startDrill = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await getDrill();
      if (!res.pack) return setError("Finish a set first.");
      nav.play(res.pack, { onClose: load });
    } catch {
      setError("Couldn't build the drill.");
    } finally {
      setBusy(false);
    }
  }, [busy, nav, load]);

  // Enter starts the next set; Escape steps back out of a character.
  // Capture phase: this runs before the session player's own key handler, so
  // the Enter that closes a finished session (which un-hides this screen
  // mid-event) is not also read as "start the next set".
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!visible() || e.target instanceof HTMLInputElement) return;
      if (document.querySelector("[data-origins-zoom]")) return; // the enlarged form owns the keyboard
      if (e.key === "Enter" && tab === "path" && path?.next && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        void startSet(path.next);
      } else if (e.key === "Escape" && stack.length > 0) back();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [visible, tab, path, stack.length, startSet, back]);

  const current = stack[stack.length - 1];
  return (
    <Screen>
      <div ref={root} className="flex flex-1 flex-col">
        <ScreenHeader
          title="甲骨文 Origins"
          onBack={back}
          right={
            path && (
              <span className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold" title="Characters learned here">
                {path.learned}
                <span className="text-xs font-semibold text-muted">/{path.total}</span>
              </span>
            )
          }
        />

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border-2 border-line bg-panel p-1">
          {(["path", "explore"] as const).map((t) => (
            <button
              key={t}
              onClick={() => (setTab(t), t === "path" && setStack([]))}
              className={`rounded-xl px-3 py-2 font-extrabold ${tab === t ? "bg-panel2 text-ink" : "text-muted"}`}
            >
              {t === "path" ? "Path" : "Explore"}
            </button>
          ))}
        </div>
        {error && <p className="mb-3 text-red">{error}</p>}

        <div className="flex-1">
          {tab === "path" ? (
            path ? (
              <PathView path={path} busy={busy} onStart={startSet} onDrill={startDrill} onOpen={open} />
            ) : (
              !error && <p className="text-muted">…</p>
            )
          ) : current ? (
            <CharPage
              key={current}
              char={current}
              onOpen={open}
              onStartSet={(id) => void startSet(id)}
              onStrokes={(c) => nav.go({ name: "hanzi", chars: c })}
            />
          ) : (
            <Search onOpen={open} visible={visible} />
          )}
        </div>

        <p className="mt-8 text-center text-[11px] leading-relaxed text-muted">
          Ancient forms: Academia Sinica 小學堂 (CC0), served via Dong Chinese · Etymology: Dong Chinese (CC BY-SA 4.0)
        </p>
      </div>
    </Screen>
  );
}

// ───────────────────────── the path ─────────────────────────

function PathView({
  path,
  busy,
  onStart,
  onDrill,
  onOpen,
}: {
  path: PathData;
  busy: boolean;
  onStart: (id: string) => void;
  onDrill: () => void;
  onOpen: (c: string) => void;
}) {
  const sets = path.stages.flatMap((s) => s.sets.map((set) => ({ set, stage: s })));
  const next = sets.find((x) => x.set.id === path.next);
  const [openStage, setOpenStage] = useState<StageKey | null>(next?.stage.key ?? path.stages[0]?.key ?? null);
  useEffect(() => {
    if (next) setOpenStage(next.stage.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.stage.key]);

  return (
    <div>
      {next ? (
        <div className="mb-3 rounded-2xl border-2 border-gold/70 bg-panel p-4">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-sm font-bold uppercase tracking-wide text-gold">
              Next · {next.stage.zh} {next.stage.title} {next.set.n}
            </span>
            <span className="text-xs text-muted">{next.set.chars.filter((c) => !c.skipped).length} characters</span>
          </div>
          <div className="mb-4 flex justify-between gap-1">
            {next.set.chars
              .filter((c) => !c.skipped)
              .map((c) => (
                <button key={c.id} onClick={() => onOpen(c.c)} title="Look at this one first" className="rounded-lg hover:bg-white/5">
                  <AncientGlyph c={c.c} form="oracle" size={46} />
                </button>
              ))}
          </div>
          <button
            onClick={() => onStart(next.set.id)}
            disabled={busy}
            className="btn3d w-full rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg"
          >
            {busy ? "…" : "Start"}
          </button>
        </div>
      ) : (
        <p className="mb-3 rounded-2xl border-2 border-green/60 bg-greensoft p-4 font-bold">Every set done.</p>
      )}

      <button
        onClick={onDrill}
        disabled={busy || path.learned === 0}
        className="btn3d mb-6 w-full rounded-2xl border-2 border-b-4 border-line bg-panel px-4 py-3 text-left disabled:text-muted"
      >
        <span className="font-extrabold">Mixed drill</span>
        <span className="ml-2 text-sm text-muted">
          {path.learned === 0
            ? "after your first set"
            : path.learned <= 12
              ? `the ${path.learned} you've learned`
              : `12 of the ${path.learned} you've learned`}
        </span>
      </button>

      <div className="flex flex-col gap-3">
        {path.stages.map((stage) => (
          <StageBlock
            key={stage.key}
            stage={stage}
            open={openStage === stage.key}
            nextId={path.next}
            busy={busy}
            onToggle={() => setOpenStage((k) => (k === stage.key ? null : stage.key))}
            onStart={onStart}
          />
        ))}
      </div>
    </div>
  );
}

function StageBlock({
  stage,
  open,
  nextId,
  busy,
  onToggle,
  onStart,
}: {
  stage: PathStage;
  open: boolean;
  nextId: string | null;
  busy: boolean;
  onToggle: () => void;
  onStart: (id: string) => void;
}) {
  const done = stage.sets.filter((s) => s.done).length;
  return (
    <section className="rounded-2xl border-2 border-line bg-panel2/30">
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={open}>
        <span className="text-2xl font-bold">{stage.zh}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-tight">{stage.title}</span>
          <span className="block text-xs leading-tight text-muted">{stage.blurb}</span>
        </span>
        <span className="text-sm font-bold">
          {done}
          <span className="text-xs font-semibold text-muted">/{stage.sets.length}</span>
        </span>
        <span className="text-muted">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2 px-3 pb-3 sm:grid-cols-3">
          {stage.sets.map((set) => (
            <SetTile key={set.id} set={set} next={set.id === nextId} busy={busy} onStart={onStart} />
          ))}
        </div>
      )}
    </section>
  );
}

function SetTile({ set, next, busy, onStart }: { set: PathSet; next: boolean; busy: boolean; onStart: (id: string) => void }) {
  return (
    <button
      onClick={() => onStart(set.id)}
      disabled={busy}
      className={`btn3d rounded-xl border-2 border-b-4 px-2.5 py-2 text-left ${
        set.done ? "border-green/50 bg-greensoft/60" : next ? "border-gold bg-panel" : "border-line bg-panel"
      }`}
    >
      <span className="flex items-center justify-between text-xs">
        <span className={next ? "font-bold text-gold" : "text-muted"}>{next ? `Next · ${set.n}` : set.n}</span>
        {set.done && <span className="font-bold text-green">✓</span>}
      </span>
      <span className="mt-0.5 flex justify-between text-xl font-semibold leading-tight">
        {set.chars.map((c) => (
          <span key={c.id} className={c.skipped ? "text-muted line-through opacity-50" : ""}>
            {c.c}
          </span>
        ))}
      </span>
    </button>
  );
}
