// ㄅㄆㄇ Zhuyin — zero to reading and typing zhuyin, taught as a mapping from
// pinyin. One stage on top (what the chosen step teaches, and its drill), the
// whole path underneath: ten symbol groups, tones, spelling rules, reading
// words, typing, and the timed sprint that unlocks zhuyin-only readings.
import { useCallback, useEffect, useRef, useState } from "react";
import { ZHUYIN_STEP_PASS, zhuyinSymbol } from "../../../../shared/zhuyin";
import { speak } from "../../audio";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { useSettings } from "../../store";
import { groupSymbols, loadDrill, loadState, nextStep, postStep, stepDone, STEPS, syncUnlock, type Step, type ZhuyinState } from "./api";
import { ZhuyinKeyboard } from "./Keyboard";
import { Sprint } from "./Sprint";
import { GroupTeach, Pips, RuleTeach, ToneTeach, Zhuyin } from "./Teach";

// The app shell imports this module at start-up, so this is where a new device
// learns that the sprint was already passed elsewhere.
void syncUnlock();

export function ZhuyinScreen({ nav }: ScreenProps) {
  const [state, setState] = useState<ZhuyinState | null>(null);
  const [chosen, setChosen] = useState<string | null>(null); // a step picked by hand; null = the next one
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sprinting, setSprinting] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const unlocked = useSettings((s) => s.zhuyinUnlocked);

  const refresh = useCallback(async (): Promise<ZhuyinState | null> => {
    try {
      const s = await loadState();
      setState(s);
      setError(null);
      return s;
    } catch {
      setError("Couldn't load your zhuyin progress.");
      return null;
    }
  }, []);
  useEffect(() => {
    void refresh();
    void syncUnlock();
  }, [refresh]);

  const step = state ? (STEPS.find((s) => s.id === chosen) ?? nextStep(state)) : null;

  async function start(s: Step | "mix") {
    if (busy) return;
    if (s !== "mix" && s.kind === "sprint") return setSprinting(true);
    const id = s === "mix" ? "mix" : s.id;
    setBusy(true);
    setError(null);
    try {
      const res = await loadDrill(id);
      if (!res.pack) return setError("Nothing to drill there yet.");
      nav.play(res.pack, {
        onComplete: (r) => {
          if (id !== "mix" && r.total > 0) saving.current = postStep(id, r.total, r.correct).catch(() => {});
        },
        onClose: () => {
          // Passed: move on to the next step. Not passed: stay on this one.
          void saving.current.then(refresh).then((fresh) => {
            const here = STEPS.find((x) => x.id === id);
            if (fresh && here && stepDone(fresh, here)) setChosen(null);
          });
        },
      });
    } catch {
      setError("Couldn't build that drill.");
    } finally {
      setBusy(false);
    }
  }

  // Enter starts the step on stage — unless a session or the sprint is on top.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Enter" || sprinting || !step || root.current?.offsetParent == null) return;
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      void start(step);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (sprinting && state) {
    return (
      <Sprint
        rules={state.sprint}
        onExit={() => {
          setSprinting(false);
          setChosen(null);
          void refresh();
        }}
      />
    );
  }

  const known = state?.symbols.filter((s) => s.state === 2).length ?? 0;
  const due = state?.symbols.filter((s) => s.due).length ?? 0;
  const met = state?.symbols.filter((s) => s.seen).length ?? 0;
  const next = state ? nextStep(state) : null;

  return (
    <Screen>
      <div ref={root}>
        <ScreenHeader
          title="ㄅㄆㄇ Zhuyin"
          onBack={nav.home}
          right={
            <span className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold" title="Symbols known">
              {state ? known : "…"}
              <span className="text-xs font-semibold text-muted">/37</span>
            </span>
          }
        />
        {error && <p className="mb-4 text-red">{error}</p>}
        {!state && !error && <p className="text-muted">…</p>}

        {state && step && (
          <>
            <Stage step={step} state={state} unlocked={unlocked} busy={busy} isNext={step.id === next?.id} onStart={() => void start(step)} />

            <div className="mb-2 mt-7 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-muted">The path</h2>
              {met > 0 && (
                <button
                  onClick={() => void start("mix")}
                  disabled={busy}
                  className="rounded-lg border-2 border-line bg-panel px-2.5 py-1 text-xs font-bold hover:border-blue"
                >
                  Review symbols{due > 0 ? ` · ${due} due` : ""}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STEPS.map((s) => (
                <StepChip
                  key={s.id}
                  step={s}
                  state={state}
                  on={s.id === step.id}
                  isNext={s.id === next?.id}
                  onPick={() => {
                    setChosen(s.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}

function StepChip({ step, state, on, isNext, onPick }: { step: Step; state: ZhuyinState; on: boolean; isNext: boolean; onPick: () => void }) {
  const done = stepDone(state, step);
  const sprint = step.kind === "sprint";
  return (
    <button
      onClick={onPick}
      aria-current={on ? "step" : undefined}
      className={`btn3d rounded-xl border-2 border-b-4 px-3 py-2 text-left ${sprint ? "col-span-2 sm:col-span-3" : ""} ${
        on ? "border-blue bg-bluesoft" : done ? "border-green/50 bg-panel" : sprint ? "border-gold/60 bg-panel" : "border-line bg-panel"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className={`font-bold ${step.kind === "group" ? "text-xl tracking-widest" : "text-lg"} ${sprint ? "text-gold" : ""}`}>
          {sprint ? "⏱ " : ""}
          {step.title}
        </span>
        {done ? (
          <span className="text-sm font-bold text-green">✓</span>
        ) : isNext ? (
          <span className="rounded-md bg-gold px-1.5 text-[0.65rem] font-extrabold uppercase text-bg">next</span>
        ) : null}
      </span>
      <span className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">{step.kind === "group" ? step.hint.split(": ")[1] : step.hint}</span>
        {step.kind === "group" && <Pips symbols={groupSymbols(state, step.group!)} />}
      </span>
    </button>
  );
}

function Stage({
  step,
  state,
  unlocked,
  busy,
  isNext,
  onStart,
}: {
  step: Step;
  state: ZhuyinState;
  unlocked: boolean;
  busy: boolean;
  isNext: boolean;
  onStart: () => void;
}) {
  const record = state.steps[step.id];
  const done = stepDone(state, step);
  const sprint = step.kind === "sprint";
  const { best, runs, passCorrect, maxWrong, seconds } = state.sprint;
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h2 className={`font-extrabold ${step.kind === "group" ? "text-3xl tracking-widest" : "text-2xl"}`}>{step.title}</h2>
          <p className="text-sm text-muted">{step.hint}</p>
        </div>
        <div className="shrink-0 text-right text-xs text-muted">
          {step.kind === "group" && <Pips symbols={groupSymbols(state, step.group!)} />}
          {record && <div>best {Math.round(record.best * 100)}%</div>}
          {done && <div className="font-bold text-green">✓ done</div>}
        </div>
      </div>

      {step.kind === "group" && <GroupTeach group={step.group!} state={state} />}
      {step.id === "tones" && <ToneTeach state={state} />}
      {step.id === "rules" && <RuleTeach state={state} />}
      {step.id === "words" && (
        <p className="text-muted">
          Twelve common words. You get the zhuyin alone and pick the word or its meaning — then the other way round, with
          spellings one symbol or one tone off.
        </p>
      )}
      {step.id === "keys" && <KeyTour />}
      {step.id === "type" && (
        <p className="text-muted">
          Eight common words. You see and hear each one; type its zhuyin. A tone key ends every syllable — space for the
          first tone, and the neutral dot is typed last even though it is written in front.
        </p>
      )}
      {sprint && (
        <div className="rounded-2xl border-2 border-gold/50 bg-panel px-4 py-3">
          <p>
            {seconds} seconds, reading and typing mixed. <b>{passCorrect} right with at most {maxWrong} wrong</b> and
            readings everywhere switch to ㄅㄆㄇ alone, pinyin on tap.
          </p>
          <p className="mt-2 text-sm text-muted">
            {runs === 0 ? "No runs yet." : `Best ${best?.correct ?? 0} right in ${runs} run${runs === 1 ? "" : "s"}.`}
            {state.unlocked ? (unlocked ? " Passed — zhuyin unlocked." : " Passed.") : ""}
          </p>
        </div>
      )}

      <button
        onClick={onStart}
        disabled={busy}
        className={`btn3d sticky bottom-3 z-10 mt-4 w-full rounded-2xl px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg shadow-[0_0_0_6px_var(--bg)] ${
          sprint ? "border-b-amber-700 bg-gold" : "border-greenedge bg-green"
        }`}
      >
        {busy ? "…" : sprint ? "Start the sprint" : done && !isNext ? "Drill again" : step.kind === "group" ? `Drill ${step.title}` : "Start"}
      </button>
      {!sprint && step.kind === "extra" && (
        <p className="mt-1.5 text-center text-xs text-muted">{Math.round(ZHUYIN_STEP_PASS * 100)}% right finishes the step.</p>
      )}
    </section>
  );
}

/** The board to look around on: tap a key to see and hear what it types. */
function KeyTour() {
  const [tapped, setTapped] = useState<string | null>(null);
  const z = tapped ? zhuyinSymbol(tapped) : undefined;
  return (
    <div>
      <p className="mb-2 text-sm text-muted">
        Every column is one group, top to bottom: ㄅㄆㄇㄈ under <b>1</b>, ㄉㄊㄋㄌ under <b>2</b>… The tone marks sit in the
        top row; first tone is the space bar. Tap around, then key in ten pinyin syllables.
      </p>
      <div className="mb-2 flex h-8 items-baseline gap-2">
        {z ? (
          <>
            <span className="text-2xl font-bold">{z.s}</span>
            <span className="text-xl font-extrabold text-gold">{z.pinyin}</span>
            <span className="text-sm text-muted">
              key {z.key.toUpperCase()} · {z.example.t} {z.example.p}
            </span>
          </>
        ) : tapped !== null ? (
          <span className="text-sm text-muted">
            <Zhuyin text={`ㄇㄚ${tapped.trim()}`} className="text-xl font-bold" /> — a tone key ends the syllable
          </span>
        ) : (
          <span className="text-sm text-muted">Tap a key.</span>
        )}
      </div>
      <ZhuyinKeyboard
        physical={false}
        onBackspace={() => setTapped(null)}
        onInput={(input) => {
          setTapped(input);
          const sym = zhuyinSymbol(input);
          if (sym) void speak(undefined, sym.example.t);
        }}
      />
    </div>
  );
}
