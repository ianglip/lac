// ⚡ Blitz — the vocabulary speedrun. Lobby → round → results, with the next
// deck fetched while the results are up so "Again" starts at once.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type BlitzDeck,
  type FinishBody,
  type FinishResult,
  ROUND_SECONDS,
  type RoundSeconds,
} from "../../../../shared/blitz";
import { api } from "../../api";
import { glyphUrl } from "../../components/Glyph";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { preloadSfx } from "../../sfx";
import "./blitz.css";
import { Game, type LocalRun } from "./Game";
import { dropPending, keepPending, loadPrefs, pendingRuns, runKey, savePrefs } from "./prefs";
import { Results, type SaveState } from "./Results";
import { SplitsBoard } from "./Splits";

type Phase = "lobby" | "play" | "results";
type DeckState = "loading" | "ready" | "failed";

const postRun = (body: FinishBody): Promise<FinishResult> =>
  api<FinishResult>("/api/blitz/finish", { method: "POST", body: JSON.stringify(body) });

/** Oracle-bone images of the first new one-character words, fetched ahead so a
 *  teach card never waits on the network. Returns the characters that are ready. */
function useOracle(deck: BlitzDeck | null): ReadonlySet<string> {
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!deck) return;
    let alive = true;
    const chars = deck.words.filter((w) => w.isNew && w.hint?.oracle && [...w.t].length === 1).slice(0, 14);
    for (const w of chars) {
      const img = new Image();
      img.onload = () => {
        if (alive) setReady((s) => (s.has(w.t) ? s : new Set([...s, w.t])));
      };
      img.src = glyphUrl(w.t, "oracle", 0);
    }
    return () => {
      alive = false;
    };
  }, [deck]);
  return ready;
}

export function BlitzScreen({ nav }: ScreenProps) {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [deck, setDeck] = useState<BlitzDeck | null>(null);
  const [deckState, setDeckState] = useState<DeckState>("loading");
  const [playing, setPlaying] = useState<{ deck: BlitzDeck; seconds: RoundSeconds; round: number } | null>(null);
  const [run, setRun] = useState<LocalRun | null>(null);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [save, setSave] = useState<SaveState>("saving");
  const body = useRef<FinishBody | null>(null);
  const oracle = useOracle(deck);

  const loadDeck = useCallback(() => {
    setDeckState("loading");
    return api<BlitzDeck>("/api/blitz/deck")
      .then((d) => {
        setDeck(d);
        setDeckState("ready");
      })
      .catch(() => setDeckState("failed"));
  }, []);

  // Opening the screen: first post any run that could not be saved last time.
  useEffect(() => {
    preloadSfx();
    let alive = true;
    void (async () => {
      for (const b of pendingRuns()) {
        try {
          await postRun(b);
          dropPending(b.key);
        } catch {
          break; // still offline: keep them for next time
        }
      }
      if (alive) void loadDeck();
    })();
    return () => {
      alive = false;
    };
  }, [loadDeck]);

  const update = (next: Partial<typeof prefs>) => {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    savePrefs(merged);
  };

  const canStart = deck !== null && deck.words.length > 0 && deckState !== "loading";

  function start(seconds: RoundSeconds = prefs.seconds) {
    if (!deck || deck.words.length === 0) return;
    if (seconds !== prefs.seconds) update({ seconds });
    setPlaying({ deck, seconds, round: (playing?.round ?? 0) + 1 });
    setPhase("play");
    window.scrollTo(0, 0);
  }

  function send() {
    const b = body.current;
    if (!b) return;
    setSave("saving");
    postRun(b)
      .then((r) => {
        dropPending(b.key);
        setResult(r);
        setSave("saved");
        void loadDeck(); // what is due has changed
      })
      .catch(() => setSave("failed"));
  }

  function finish(done: LocalRun) {
    if (!playing || done.answers.length === 0) {
      setPhase("lobby"); // nothing answered: nothing to record
      return;
    }
    setRun(done);
    setResult(null);
    body.current = { key: runKey(), seconds: playing.seconds, ms: done.ms, answers: done.answers };
    keepPending(body.current);
    setPhase("results");
    window.scrollTo(0, 0);
    send();
  }

  const canAgain = canStart && save !== "saving";
  const keys = useRef({ phase, canStart, canAgain, start, update, home: nav.home });
  keys.current = { phase, canStart, canAgain, start, update, home: nav.home };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (k.phase === "play" || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const pick = ROUND_SECONDS["123".indexOf(e.key)];
      const go = e.key === "Enter" || e.key === " ";
      if (e.key === "Escape") return k.home();
      if (k.phase === "lobby") {
        if (pick) k.update({ seconds: pick });
        else if (go && k.canStart) {
          e.preventDefault();
          k.start();
        }
        return;
      }
      if (!k.canAgain) return;
      if (pick) k.start(pick);
      else if (go) {
        e.preventDefault();
        k.start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (phase === "play" && playing) {
    return (
      <Game
        key={playing.round}
        deck={playing.deck}
        seconds={playing.seconds}
        speakOn={prefs.speak}
        oracle={oracle}
        onDone={finish}
      />
    );
  }

  if (phase === "results" && playing && run) {
    const words = new Map(playing.deck.words.map((w) => [w.id, w]));
    return (
      <Results
        seconds={playing.seconds}
        run={run}
        result={result}
        save={save}
        missed={run.missed.map((id) => words.get(id)).filter((w) => w !== undefined)}
        bests={playing.deck.bests}
        canAgain={canAgain}
        onAgain={start}
        onRetry={send}
        onHome={nav.home}
      />
    );
  }

  const fresh = deck?.words.filter((w) => w.isNew).length ?? 0;
  return (
    <Screen>
      <ScreenHeader
        title="⚡ Blitz"
        onBack={nav.home}
        right={
          <button
            onClick={() => update({ speak: !prefs.speak })}
            aria-pressed={prefs.speak}
            title="Say each word aloud"
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold"
          >
            {prefs.speak ? "🔊 on" : "🔇 off"}
          </button>
        }
      />

      <p className="mb-4 h-5 text-sm text-muted" data-testid="blitz-deck">
        {deck
          ? `${deck.dueCount} due · ${fresh} new words ready`
          : deckState === "failed"
            ? "Couldn't load the deck."
            : "Dealing…"}
        {deckState === "failed" && (
          <button onClick={() => void loadDeck()} className="ml-2 font-bold underline">
            Retry
          </button>
        )}
      </p>

      <div className="grid grid-cols-3 gap-2.5">
        {ROUND_SECONDS.map((s, i) => {
          const on = s === prefs.seconds;
          const best = deck?.bests[s];
          return (
            <button
              key={s}
              onClick={() => update({ seconds: s })}
              aria-pressed={on}
              className={`btn3d relative rounded-2xl border-2 border-b-4 px-2 py-4 text-center ${
                on ? "border-gold bg-panel2" : "border-line bg-panel"
              }`}
            >
              <span className="absolute left-2.5 top-1.5 hidden text-[11px] font-bold text-muted [@media(pointer:fine)]:inline">
                {i + 1}
              </span>
              <div className={`text-3xl font-extrabold ${on ? "text-gold" : ""}`}>{s}</div>
              <div className="text-xs text-muted">seconds</div>
              <div className="mt-1.5 text-xs font-bold tabular-nums text-muted">
                {best ? `best ${best.score.toLocaleString()}` : "no run yet"}
              </div>
            </button>
          );
        })}
      </div>

      <button
        onClick={() => start()}
        disabled={!canStart}
        data-testid="blitz-start"
        className="btn3d mt-4 rounded-2xl border-b-4 border-b-amber-700 bg-gold px-6 py-5 text-2xl font-extrabold text-bg"
      >
        Go <span className="hidden text-sm opacity-70 [@media(pointer:fine)]:inline">⏎</span>
      </button>

      <p className="mb-6 mt-4 text-sm leading-snug text-muted">
        Four options, tap or keys 1–4. Fast answers score more and push a word further out; a miss breaks the combo
        and the card comes back. New words flash first, with the clock stopped.
      </p>

      {deck && <SplitsBoard splits={deck.splits} />}
    </Screen>
  );
}
