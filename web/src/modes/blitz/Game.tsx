// One Blitz round. The rules (what comes next, points, combo) are the pure
// functions in shared/blitz.ts; this file is the clock, the input and the
// screen. The round clock only runs while a question is waiting for an answer:
// teach cards and the reveal after a miss are free.
import { useEffect, useReducer, useRef, useState } from "react";
import {
  afterAnswer,
  applyAnswer,
  type BlitzAnswer,
  type BlitzCard,
  type BlitzDeck,
  type BlitzWord,
  COMBO_STEP,
  comboMultiplier,
  createPacer,
  MAX_MULTIPLIER,
  nextStep,
  type Pacer,
  pointsFor,
  reshuffled,
  type RoundSeconds,
  type Score,
  type Step,
  ZERO_SCORE,
} from "../../../../shared/blitz";
import { speak, stopClip } from "../../audio";
import { AncientGlyph } from "../../components/Glyph";
import { Reading } from "../../reading";
import { playSfx, preloadSfx } from "../../sfx";
import { useSettings } from "../../store";

export type LocalRun = {
  answers: BlitzAnswer[];
  ms: number; // wall time, pauses left out
  score: Score;
  missed: number[]; // word ids, in the order they were first missed
  taught: number;
};

const RIGHT_MS = 220; // a right answer shows for this long
const MISS_MS = 2200; // a miss shows the answer this long…
const MISS_LOCK_MS = 450; // …and can be tapped away after this
const TEACH_MS = 2200;
const TEACH_HINT_MS = 2800; // a teach card with a hint stays a little longer
const TAP_MS = 300;

type TestStep = Extract<Step, { kind: "test" }>;
type View =
  | { kind: "teach"; word: BlitzWord }
  | { kind: "test"; word: BlitzWord; card: BlitzCard; step: TestStep };
type Result = { choice: number; correct: boolean; points: number };

type G = {
  words: Map<number, BlitzWord>;
  seed: number;
  pacer: Pacer;
  view: View | null;
  n: number; // step counter, also the React key of the card
  result: Result | null;
  score: Score;
  answers: BlitzAnswer[];
  missed: number[];
  taught: number;
  over: boolean;
};

type Action = { type: "answer"; choice: number; ms: number } | { type: "next"; from: number } | { type: "end" };

function draw(g: G): G {
  let pacer = g.pacer;
  for (let guard = 0; guard < 8; guard++) {
    const res = nextStep(pacer);
    if (!res) break;
    pacer = res.pacer;
    const word = g.words.get(res.step.id);
    if (!word) continue;
    const n = g.n + 1;
    if (res.step.kind === "teach") {
      return { ...g, pacer, n, result: null, taught: g.taught + 1, view: { kind: "teach", word } };
    }
    const step = res.step;
    const base = word.cards.find((c) => c.type === step.type) ?? word.cards[0];
    if (!base) continue;
    // A card that comes back has its options in another order.
    const card = step.nth > 0 ? reshuffled(base, g.seed + n * 7919) : base;
    return { ...g, pacer, n, result: null, view: { kind: "test", word, card, step: { ...step, type: card.type } } };
  }
  return { ...g, pacer, view: null, over: true };
}

function init(deck: BlitzDeck): G {
  return draw({
    words: new Map(deck.words.map((w) => [w.id, w])),
    seed: deck.seed,
    pacer: createPacer(deck.words, deck.seed),
    view: null,
    n: 0,
    result: null,
    score: ZERO_SCORE,
    answers: [],
    missed: [],
    taught: 0,
    over: false,
  });
}

function reduce(g: G, a: Action): G {
  switch (a.type) {
    case "answer": {
      if (g.over || g.result || g.view?.kind !== "test") return g;
      const { word, card, step } = g.view;
      const correct = a.choice === card.answer;
      return {
        ...g,
        result: { choice: a.choice, correct, points: pointsFor(correct, a.ms, g.score.combo) },
        score: applyAnswer(g.score, correct, a.ms),
        answers: [...g.answers, { id: word.id, type: card.type, correct, ms: a.ms }],
        missed: correct || g.missed.includes(word.id) ? g.missed : [...g.missed, word.id],
        pacer: afterAnswer(g.pacer, step, correct),
      };
    }
    case "next":
      return g.over || a.from !== g.n ? g : draw(g);
    case "end":
      return g.over ? g : { ...g, over: true };
  }
}

const PROMPT: Record<BlitzCard["type"], string> = {
  w2m: "Meaning?",
  m2w: "Which word?",
  r2w: "Which word is this?",
  s2t: "Traditional?",
};

export function Game({
  deck,
  seconds,
  speakOn,
  oracle,
  onDone,
}: {
  deck: BlitzDeck;
  seconds: RoundSeconds;
  speakOn: boolean;
  /** Characters whose oracle-bone image is already loaded (shown on teach cards). */
  oracle: ReadonlySet<string>;
  onDone: (run: LocalRun) => void;
}) {
  const [g, dispatch] = useReducer(reduce, deck, init);
  const phonetics = useSettings((s) => s.phonetics);
  const total = seconds * 1000;

  // The round clock. `left` only goes down while a question is waiting.
  const left = useRef(total);
  const askAt = useRef<number | null>(null);
  const carried = useRef(0); // answer time already spent on this question before a pause
  const resultAt = useRef(0);
  const startedAt = useRef(performance.now());
  const pausedMs = useRef(0);
  const pausedAt = useRef<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shownSecs = useRef<number>(seconds);
  const [secs, setSecs] = useState<number>(seconds);
  const [paused, setPaused] = useState(false);

  // Teach-card countdown (pausable: hold the card to keep reading).
  const teach = useRef<{ left: number; at: number | null; shownAt: number; downAt: number; timer: number }>({
    left: 0,
    at: null,
    shownAt: 0,
    downAt: 0,
    timer: 0,
  });
  const [held, setHeld] = useState(false);

  const gRef = useRef(g);
  gRef.current = g;
  const sent = useRef(false);

  useEffect(() => preloadSfx(), []);
  useEffect(() => stopClip, []);

  const goNext = (from: number) => {
    if (left.current <= 0) dispatch({ type: "end" });
    else dispatch({ type: "next", from });
  };

  const say = (word: BlitzWord) => {
    if (speakOn) void speak(undefined, word.t);
  };

  function answer(choice: number) {
    const s = gRef.current;
    if (s.over || s.result || s.view?.kind !== "test" || askAt.current === null) return;
    const now = performance.now();
    const spent = now - askAt.current;
    left.current -= spent;
    const ms = Math.round(carried.current + spent);
    askAt.current = null;
    carried.current = 0;
    resultAt.current = now;
    const correct = choice === s.view.card.answer;
    playSfx(correct ? "correct" : "wrong");
    // The reading card has already said it; everything else says the word as the answer lands.
    if (!correct || s.view.card.type !== "r2w") say(s.view.word);
    dispatch({ type: "answer", choice, ms });
  }

  /** Leave the reveal after a miss (a tap or a key; it also moves on by itself). */
  function proceed() {
    const s = gRef.current;
    if (s.over || !s.result || s.result.correct) return;
    if (performance.now() - resultAt.current < MISS_LOCK_MS) return;
    goNext(s.n);
  }

  function stopTeach() {
    const t = teach.current;
    if (t.at === null) return;
    window.clearTimeout(t.timer);
    t.left -= performance.now() - t.at;
    t.at = null;
  }
  function startTeach() {
    const t = teach.current;
    const n = gRef.current.n;
    if (t.at !== null || gRef.current.view?.kind !== "teach") return;
    t.at = performance.now();
    t.timer = window.setTimeout(() => goNext(n), Math.max(150, t.left));
  }
  function holdTeach() {
    if (gRef.current.view?.kind !== "teach" || pausedAt.current !== null) return;
    teach.current.downAt = performance.now();
    stopTeach();
    setHeld(true);
  }
  function releaseTeach() {
    const t = teach.current;
    if (gRef.current.view?.kind !== "teach" || t.at !== null || pausedAt.current !== null) return;
    setHeld(false);
    const now = performance.now();
    // A tap moves on; a hold just keeps the card up while it lasts.
    if (now - t.downAt < TAP_MS && now - t.shownAt > 250) goNext(gRef.current.n);
    else startTeach();
  }
  function skipTeach() {
    const s = gRef.current;
    if (s.view?.kind !== "teach" || performance.now() - teach.current.shownAt < 250) return;
    goNext(s.n);
  }

  function pause() {
    const s = gRef.current;
    if (s.over || pausedAt.current !== null) return;
    const now = performance.now();
    if (askAt.current !== null) {
      const spent = now - askAt.current;
      left.current -= spent;
      carried.current += spent;
      askAt.current = null;
    }
    stopTeach();
    pausedAt.current = now;
    setPaused(true);
  }
  function resume() {
    if (pausedAt.current === null) return;
    const now = performance.now();
    pausedMs.current += now - pausedAt.current;
    pausedAt.current = null;
    setPaused(false);
    setHeld(false);
    const s = gRef.current;
    if (s.view?.kind === "test" && !s.result) askAt.current = now;
    else startTeach();
  }

  const act = useRef({ answer, proceed, skipTeach, pause, resume });
  act.current = { answer, proceed, skipTeach, pause, resume };

  // A new card: start its clock (a question) or its countdown (a teach card).
  useEffect(() => {
    const s = gRef.current;
    if (s.over || !s.view) return;
    if (s.view.kind === "test") {
      carried.current = 0;
      askAt.current = pausedAt.current === null ? performance.now() : null;
      if (s.view.card.type === "r2w") say(s.view.word);
      return;
    }
    const t = teach.current;
    t.left = s.view.word.hint ? TEACH_HINT_MS : TEACH_MS;
    t.at = null;
    t.shownAt = performance.now();
    setHeld(false);
    if (pausedAt.current === null) startTeach();
    say(s.view.word);
    return () => window.clearTimeout(t.timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.n, g.over]);

  // After an answer: straight on when right, the answer for a moment when wrong.
  useEffect(() => {
    if (!g.result || g.over) return;
    const n = g.n;
    const timer = window.setTimeout(() => goNext(n), g.result.correct ? RIGHT_MS : MISS_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.result, g.n, g.over]);

  // The clock face, and time running out.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const now = performance.now();
      const rem = askAt.current === null ? left.current : left.current - (now - askAt.current);
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, rem) / total})`;
      const s = Math.ceil(Math.max(0, rem) / 1000);
      if (s !== shownSecs.current) {
        shownSecs.current = s;
        setSecs(s);
      }
      if (rem <= 0 && askAt.current !== null) {
        left.current = 0;
        askAt.current = null;
        dispatch({ type: "end" });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total]);

  useEffect(() => {
    if (!g.over || sent.current) return;
    sent.current = true;
    stopClip();
    if (g.answers.length > 0) playSfx("complete");
    onDone({
      answers: g.answers,
      ms: Math.round(performance.now() - startedAt.current - pausedMs.current),
      score: g.score,
      missed: g.missed,
      taught: g.taught,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.over]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const s = gRef.current;
      if (s.over) return;
      const digit = "1234".indexOf(e.key);
      const go = e.key === "Enter" || e.key === " ";
      if (e.key === "Escape") {
        e.preventDefault();
        if (pausedAt.current === null) act.current.pause();
        else act.current.resume();
        return;
      }
      if (digit < 0 && !go) return;
      e.preventDefault();
      if (pausedAt.current !== null) return act.current.resume();
      if (s.view?.kind === "teach") return act.current.skipTeach();
      if (s.result) return act.current.proceed();
      if (digit >= 0) act.current.answer(digit);
    };
    const onHide = () => {
      if (document.hidden) act.current.pause();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  const urgent = secs <= 10;
  const view = g.view;
  return (
    <div className="blitz-game fixed inset-0 z-10 flex justify-center bg-bg" onPointerDown={proceed}>
      <div className="my-auto flex h-full max-h-[860px] w-full max-w-xl flex-col px-4 pb-5 pt-3">
        <header>
          <div className="flex items-center gap-3">
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={pause}
              aria-label="Pause"
              className="-ml-1 px-1 text-lg text-muted hover:text-ink"
            >
              ❚❚
            </button>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-panel2">
              <div
                ref={bar}
                className={`h-full origin-left rounded-full ${urgent ? "blitz-urgent bg-red" : "bg-gold"}`}
              />
            </div>
            <span
              data-testid="blitz-clock"
              className={`w-9 text-right text-lg font-extrabold tabular-nums ${urgent ? "text-red" : ""}`}
            >
              {secs}
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between">
            <div className="relative">
              <div data-testid="blitz-score" className="text-4xl font-extrabold leading-none tabular-nums">
                {g.score.score.toLocaleString()}
              </div>
              {g.result?.correct && (
                <span
                  key={g.n}
                  className="blitz-pop absolute left-full top-0 ml-2 whitespace-nowrap text-xl font-extrabold text-gold"
                >
                  +{g.result.points}
                </span>
              )}
            </div>
            <Combo combo={g.score.combo} />
          </div>
        </header>

        {view?.kind === "teach" && (
          <TeachCard
            key={g.n}
            word={view.word}
            ms={view.word.hint ? TEACH_HINT_MS : TEACH_MS}
            held={held || paused}
            showOracle={oracle.has(view.word.t)}
            onDown={holdTeach}
            onUp={releaseTeach}
          />
        )}

        {view?.kind === "test" && (
          <>
            <main key={g.n} className="blitz-in flex flex-1 flex-col items-center justify-center text-center">
              <div className="mb-3 text-xs font-bold uppercase tracking-widest text-muted">
                {PROMPT[view.card.type]}
                {view.step.again && <span className="text-red"> · again</span>}
              </div>
              <Stem view={view} onSay={() => void speak(undefined, view.word.t)} />
              {/* The whole word once answered. Space is kept for it so nothing jumps. */}
              <div
                className={`mt-4 flex min-h-12 flex-wrap items-baseline justify-center gap-x-3 gap-y-1 px-2 ${
                  g.result ? "" : "invisible"
                }`}
              >
                <span className="text-2xl font-semibold">{view.word.t}</span>
                <Reading token={view.word} mode={phonetics} stacked={false} className="text-lg" />
                <span className={`text-base ${g.result && !g.result.correct ? "text-ink" : "text-muted"}`}>
                  {view.word.g}
                </span>
              </div>
            </main>
            <Options key={`o${g.n}`} card={view.card} result={g.result} onPick={answer} />
            <div className="mt-2 h-4 text-center text-xs text-muted">
              {g.result && !g.result.correct ? "tap to go on" : ""}
            </div>
          </>
        )}
      </div>

      {paused && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-bg/95"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="text-2xl font-extrabold">Paused</div>
          <button
            onClick={resume}
            className="btn3d rounded-2xl border-b-4 border-b-amber-700 bg-gold px-10 py-4 text-xl font-extrabold text-bg"
          >
            Resume
          </button>
          <button onClick={() => dispatch({ type: "end" })} className="text-sm font-bold text-muted underline">
            End the run here
          </button>
        </div>
      )}
    </div>
  );
}

function Combo({ combo }: { combo: number }) {
  const mult = comboMultiplier(combo);
  const maxed = mult >= MAX_MULTIPLIER;
  const filled = maxed ? COMBO_STEP : combo % COMBO_STEP;
  const tone = mult >= 4 ? "text-gold" : mult === 3 ? "text-green" : mult === 2 ? "text-blue" : "text-muted";
  return (
    <div className="flex flex-col items-end gap-1" data-testid="blitz-combo" data-combo={combo}>
      <div className="flex items-baseline gap-2">
        {combo >= 2 && <span className="text-sm font-bold text-muted">{combo} in a row</span>}
        <span key={mult} className={`blitz-bump text-3xl font-extrabold leading-none ${tone}`}>
          ×{mult}
        </span>
      </div>
      <div className="flex gap-1">
        {Array.from({ length: COMBO_STEP }, (_, i) => (
          <span key={i} className={`h-1.5 w-5 rounded-full ${i < filled ? "bg-gold" : "bg-panel2"}`} />
        ))}
      </div>
    </div>
  );
}

const wordSize = (t: string): string => {
  const n = [...t].length;
  return n <= 2 ? "text-8xl" : n === 3 ? "text-7xl" : n === 4 ? "text-6xl" : "text-5xl";
};

function Stem({ view, onSay }: { view: Extract<View, { kind: "test" }>; onSay: () => void }) {
  const phonetics = useSettings((s) => s.phonetics);
  const { word, card } = view;
  switch (card.type) {
    case "w2m":
      return <div className={`font-semibold leading-tight ${wordSize(word.t)}`}>{word.t}</div>;
    case "m2w":
      return (
        <div className="px-2">
          <div className="text-3xl font-extrabold leading-snug">{word.g}</div>
          {word.more && <div className="mt-2 line-clamp-2 text-sm text-muted">{word.more}</div>}
        </div>
      );
    case "r2w":
      return (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            onSay();
          }}
          aria-label="Hear it again"
          className="flex items-center gap-3 rounded-2xl bg-bluesoft px-6 py-4"
        >
          <span className="text-2xl">🔊</span>
          <Reading token={word} mode={phonetics} className="text-4xl font-bold" />
        </button>
      );
    case "s2t":
      return (
        <div>
          <div className={`font-semibold leading-tight ${wordSize(word.simp ?? word.t)}`}>{word.simp ?? word.t}</div>
          <div className="mt-2 text-sm text-muted">简 → 繁</div>
        </div>
      );
  }
}

function Options({
  card,
  result,
  onPick,
}: {
  card: BlitzCard;
  result: Result | null;
  onPick: (i: number) => void;
}) {
  const words = card.type !== "w2m";
  const longest = Math.max(...card.options.map((o) => [...o].length));
  const size = words ? (longest <= 2 ? "text-4xl" : longest <= 3 ? "text-3xl" : "text-2xl") : "text-base";
  return (
    <div className={words ? "grid grid-cols-2 gap-2.5" : "flex flex-col gap-2"}>
      {card.options.map((text, i) => {
        const right = result !== null && i === card.answer;
        const wrongPick = result !== null && !result.correct && i === result.choice;
        const state = right
          ? `border-green bg-greensoft ${result?.correct ? "blitz-hit" : ""}`
          : wrongPick
            ? "shake border-red bg-redsoft"
            : result
              ? "border-line bg-panel opacity-40"
              : "border-line bg-panel active:bg-panel2";
        return (
          <button
            key={i}
            data-option={i + 1}
            data-answer={i === card.answer ? "1" : undefined}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              onPick(i);
            }}
            className={`btn3d relative rounded-2xl border-2 border-b-4 font-semibold ${state} ${
              words
                ? `flex min-h-24 items-center justify-center px-2 py-3 ${size}`
                : `min-h-14 px-4 py-2.5 pl-9 text-left leading-snug ${size}`
            }`}
          >
            <span
              className={`absolute text-[11px] font-bold text-muted ${
                words ? "left-2.5 top-1.5" : "left-3 top-1/2 -translate-y-1/2"
              } hidden [@media(pointer:fine)]:inline`}
            >
              {i + 1}
            </span>
            {text}
          </button>
        );
      })}
    </div>
  );
}

function TeachCard({
  word,
  ms,
  held,
  showOracle,
  onDown,
  onUp,
}: {
  word: BlitzWord;
  ms: number;
  held: boolean;
  showOracle: boolean;
  onDown: () => void;
  onUp: () => void;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const hint = word.hint;
  return (
    <main
      className="blitz-in flex flex-1 cursor-pointer flex-col items-center justify-center text-center"
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
      data-testid="blitz-teach"
    >
      <span className="mb-4 rounded-full bg-gold px-3 py-0.5 text-xs font-extrabold tracking-widest text-bg">
        NEW
      </span>
      <Reading token={word} mode={phonetics} className="text-2xl font-bold" />
      <div className="mt-1 flex items-center gap-4">
        {showOracle && hint?.oracle && (
          <span className="flex flex-col items-center">
            <AncientGlyph c={word.t} form="oracle" size={76} />
            <span className="text-[10px] text-gold">甲骨文</span>
          </span>
        )}
        <span className={`font-semibold leading-tight ${wordSize(word.t)}`}>{word.t}</span>
      </div>
      {word.simp && (
        <div className="mt-1 text-sm text-muted">
          you know <span className="text-xl text-ink">{word.simp}</span>
        </div>
      )}
      <div className="mt-4 px-2 text-2xl font-extrabold leading-snug">{word.g}</div>
      {word.more && <div className="mt-1 line-clamp-2 px-4 text-sm text-muted">{word.more}</div>}
      {hint?.origin && <p className="mt-4 max-w-sm px-3 text-sm leading-snug text-gold">{hint.origin}</p>}
      {hint?.parts && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 px-2 text-sm">
          {hint.parts.map((p, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span className="text-muted">+</span>}
              <span className="rounded-xl border-2 border-line bg-panel px-3 py-1.5">
                <span className="mr-2 text-xl font-semibold">{p.c}</span>
                <span className="text-muted">{p.g}</span>
              </span>
            </span>
          ))}
        </div>
      )}
      <div className="mt-6 h-1.5 w-40 overflow-hidden rounded-full bg-panel2">
        <div
          className="blitz-drain h-full rounded-full bg-gold"
          style={{ animationDuration: `${ms}ms`, animationPlayState: held ? "paused" : "running" }}
        />
      </div>
      <div className="mt-2 text-xs text-muted">tap to go · hold to keep · clock stopped</div>
    </main>
  );
}
