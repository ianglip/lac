// The eight exercise renderers. Each registers a grader with the player via
// onWire({ready, grade}) whenever its answer state changes.
import { useEffect, useRef, useState } from "react";
import type { Exercise, Sentence, Token } from "../../../shared/schemas";
import { playClip, speak, stopClip } from "../audio";
import { Reading } from "../reading";
import { playSfx } from "../sfx";
import { useSettings } from "../store";
import { soleTone, toneColor } from "../tones";
import { SentenceLine, SpeakerButton, TokenHint } from "./SentenceLine";
import { TileRow, useTiles } from "./Tiles";
import { WriteChar } from "./WriteChar";

export type Grade = { correct: boolean; correctAnswer?: string; detail?: Record<string, unknown> };
export type Wire = { ready: boolean; grade: () => Grade };
type Props<T extends Exercise["type"]> = {
  exercise: Extract<Exercise, { type: T }>;
  status: "active" | "correct" | "wrong";
  onWire: (w: Wire) => void;
};

const sentenceText = (s: Sentence) => s.tokens.map((t) => t.t).join("");

function Instruction({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-5 text-lg font-bold text-muted">{children}</h2>;
}

// ---------- translate_to_zh ----------
export function TranslateToZh({ exercise, status, onWire }: Props<"translate_to_zh">) {
  const tiles = useTiles(exercise.bank);
  const answer = sentenceText(exercise.sentence);
  useEffect(() => {
    const picked = tiles.picked.map((i) => exercise.bank[i]!.t).join("");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: picked === answer,
        correctAnswer: answer,
        detail: { given: picked },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Translate into Chinese</Instruction>
      <p className="mb-6 text-2xl font-semibold">{exercise.sentence.en}</p>
      <TileRow state={tiles} disabled={status !== "active"} render={(t: Token) => <TileFace token={t} />} />
    </div>
  );
}

// ---------- listen_tiles ----------
export function ListenTiles({ exercise, status, onWire }: Props<"listen_tiles">) {
  const tiles = useTiles(exercise.bank);
  const answer = sentenceText(exercise.sentence);
  useEffect(() => {
    const picked = tiles.picked.map((i) => exercise.bank[i]!.t).join("");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: picked === answer,
        correctAnswer: `${answer} — ${exercise.sentence.en}`,
        detail: { given: picked },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Type what you hear</Instruction>
      <div className="mb-6">
        <SpeakerButton sentence={exercise.sentence} autoplay />
      </div>
      <TileRow state={tiles} disabled={status !== "active"} render={(t: Token) => <TileFace token={t} />} />
    </div>
  );
}

// ---------- translate_to_en ----------
export function TranslateToEn({ exercise, status, onWire }: Props<"translate_to_en">) {
  const tiles = useTiles(exercise.bank);
  useEffect(() => {
    const given = tiles.picked.map((i) => exercise.bank[i]!).join(" ");
    const want = exercise.answer.join(" ");
    onWire({
      ready: tiles.picked.length > 0,
      grade: () => ({
        correct: given.toLowerCase() === want.toLowerCase(),
        correctAnswer: want,
        detail: { given },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.picked]);
  return (
    <div>
      <Instruction>Translate into English</Instruction>
      <div className="mb-6">
        <SentenceLine sentence={exercise.sentence} autoplay />
      </div>
      <TileRow state={tiles} disabled={status !== "active"} render={(w: string) => w} />
    </div>
  );
}

// ---------- cloze ----------
export function Cloze({ exercise, status, onWire }: Props<"cloze">) {
  const [choice, setChoice] = useState<number | null>(null);
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice]!.t === exercise.answer,
        correctAnswer: exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice]!.t : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  const blanked: Sentence = {
    ...exercise.sentence,
    tokens: exercise.sentence.tokens.map((t, i) =>
      i === exercise.blankIndex
        ? { t: choice !== null ? exercise.options[choice]!.t : "＿＿" }
        : t,
    ),
  };
  return (
    <div>
      <Instruction>Fill in the blank</Instruction>
      <div className="mb-2 text-sm text-muted">{exercise.sentence.en}</div>
      <div className="mb-7">
        <SentenceLine sentence={blanked} showAudio={false} />
      </div>
      <div className="flex flex-wrap gap-2">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-2.5 text-xl font-semibold ${
              choice === i ? "border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            <TileFace token={opt} />
            {phonetics !== "off" && (
              <span className="ml-2 text-sm">
                <Reading token={opt} mode={phonetics} />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- match_pairs ----------
export function MatchPairs({ exercise, onWire }: Props<"match_pairs">) {
  const [leftPick, setLeftPick] = useState<number | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [misses, setMisses] = useState(0);
  const [shakeIdx, setShakeIdx] = useState<number | null>(null);
  const rightOrder = useRef<number[]>(shuffleSeeded([...exercise.pairs.keys()], exercise.id));
  useEffect(() => {
    onWire({
      ready: done.size === exercise.pairs.length,
      grade: () => ({ correct: true, detail: { misses } }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, misses]);

  function pickRight(pairIdx: number) {
    if (leftPick === null || done.has(pairIdx)) return;
    if (pairIdx === leftPick) {
      const next = new Set(done);
      next.add(pairIdx);
      setDone(next);
      setLeftPick(null);
      playSfx("tap");
    } else {
      setMisses((m) => m + 1);
      setShakeIdx(pairIdx);
      setTimeout(() => setShakeIdx(null), 500);
    }
  }

  const btn = "btn3d w-full rounded-xl border-2 border-b-4 px-3 py-2.5 text-lg font-semibold text-left";
  return (
    <div>
      <Instruction>Match the pairs</Instruction>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-2.5">
          {exercise.pairs.map((p, i) => (
            <button
              key={i}
              disabled={done.has(i)}
              onClick={() => {
                setLeftPick(leftPick === i ? null : i);
                playSfx("tap");
              }}
              className={`${btn} ${
                done.has(i)
                  ? "border-greensoft bg-greensoft text-muted"
                  : leftPick === i
                    ? "border-blue bg-bluesoft"
                    : "border-line bg-panel"
              }`}
            >
              <TileFace token={p.zh} />
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {rightOrder.current.map((pairIdx) => (
            <button
              key={pairIdx}
              disabled={done.has(pairIdx)}
              onClick={() => pickRight(pairIdx)}
              className={`${btn} ${shakeIdx === pairIdx ? "shake border-red" : ""} ${
                done.has(pairIdx) ? "border-greensoft bg-greensoft text-muted" : "border-line bg-panel"
              }`}
            >
              {exercise.pairs[pairIdx]!.en}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function shuffleSeeded<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = (Math.imul(h ^ c.charCodeAt(0), 16777619)) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

// ---------- speak ----------
export function Speak({ exercise, status, onWire }: Props<"speak">) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [self, setSelf] = useState<null | boolean>(null);
  const chunks = useRef<Blob[]>([]);
  const own = useRef<HTMLAudioElement | null>(null);
  const live = useRef<MediaRecorder | null>(null);
  // Moving on mid-recording must release the mic and stop your own playback.
  useEffect(
    () => () => {
      live.current?.stream.getTracks().forEach((t) => t.stop());
      own.current?.pause();
    },
    [],
  );
  useEffect(() => {
    onWire({
      ready: self !== null,
      grade: () => ({
        correct: self === true,
        correctAnswer: sentenceText(exercise.sentence),
        detail: { selfGraded: true },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [self]);

  async function toggleRecord() {
    if (rec) {
      rec.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (e) => chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        live.current = null;
        setUrl(URL.createObjectURL(new Blob(chunks.current, { type: r.mimeType })));
        setRec(null);
        playSfx("record-stop");
      };
      stopClip(); // don't record over the model audio
      r.start();
      live.current = r;
      setRec(r);
      playSfx("record-start");
    } catch {
      setSelf(true); // no mic — treat as skip
    }
  }

  return (
    <div>
      <Instruction>Say it out loud</Instruction>
      <div className="mb-7">
        <SentenceLine sentence={exercise.sentence} autoplay />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => void toggleRecord()}
          disabled={status !== "active"}
          className={`btn3d rounded-2xl border-b-4 px-5 py-3 text-lg font-bold ${
            rec ? "animate-pulse border-rededge bg-red text-white" : "border-blue/60 bg-bluesoft"
          }`}
        >
          {rec ? "■ Stop" : "🎙️ Record"}
        </button>
        {url && (
          <>
            <button
              onClick={() => {
                stopClip();
                own.current?.pause();
                own.current = new Audio(url);
                void own.current.play().catch(() => {});
              }}
              className="btn3d rounded-2xl border-b-4 border-line bg-panel px-4 py-3"
            >
              ▶ Yours
            </button>
            <span className="text-sm text-muted">Compare, then be honest:</span>
            <button
              onClick={() => setSelf(true)}
              className={`btn3d rounded-2xl border-b-4 px-4 py-3 font-bold ${self === true ? "border-greenedge bg-green text-bg" : "border-line bg-panel"}`}
            >
              Sounded right
            </button>
            <button
              onClick={() => setSelf(false)}
              className={`btn3d rounded-2xl border-b-4 px-4 py-3 font-bold ${self === false ? "border-rededge bg-red text-white" : "border-line bg-panel"}`}
            >
              Needs work
            </button>
          </>
        )}
        {!url && !rec && (
          <button onClick={() => setSelf(true)} className="text-sm text-muted underline">
            Can't speak right now
          </button>
        )}
      </div>
      <p className="mt-4 text-xs text-muted">
        Proper pronunciation scoring arrives with the speech phase — for now, self-grade.
      </p>
    </div>
  );
}

// ---------- choice_gloss ----------
export function ChoiceGloss({ exercise, status, onWire }: Props<"choice_gloss">) {
  const [choice, setChoice] = useState<number | null>(null);
  useEffect(() => {
    if (exercise.audio) playClip(exercise.audio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice] === exercise.answer,
        correctAnswer: exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice] : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>What does this mean?</Instruction>
      <div className="mb-7 flex items-center gap-4">
        {exercise.audio && (
          <button
            aria-label="Play audio"
            onClick={() => playClip(exercise.audio)}
            className="btn3d rounded-xl border-b-4 border-b-blue-900/70 bg-bluesoft px-3 py-2 text-lg"
          >
            🔊
          </button>
        )}
        <TokenHint token={{ ...exercise.word, g: undefined }} size="text-5xl" />
      </div>
      <div className="flex flex-col gap-2.5">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 text-left text-lg font-semibold ${
              choice === i ? "border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- choice_word ----------
export function ChoiceWord({ exercise, status, onWire }: Props<"choice_word">) {
  const [choice, setChoice] = useState<number | null>(null);
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice]!.t === exercise.answer,
        correctAnswer: exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice]!.t : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>Which word means…</Instruction>
      <p className="mb-7 text-3xl font-bold">“{exercise.gloss}”</p>
      <div className="flex flex-wrap gap-2.5">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 text-2xl font-semibold ${
              choice === i ? "border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            <span className="inline-flex flex-col items-center">
              {phonetics !== "off" && <Reading token={opt} mode={phonetics} className="text-xs" />}
              {opt.t}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- etym_card ----------
export function EtymCard({ exercise, onWire }: Props<"etym_card">) {
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const roleColor = { semantic: "text-green", phonetic: "text-blue", form: "text-gold" } as const;
  const roleName = { semantic: "meaning", phonetic: "sound", form: "form" } as const;
  return (
    <div>
      <Instruction>Why this character looks the way it does</Instruction>
      <div className="mb-5 flex items-end gap-5">
        <div className="text-8xl font-bold">{exercise.char}</div>
        <div className="pb-2 text-lg text-muted">{exercise.meaning}</div>
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        {exercise.components.map((c, i) => (
          <div key={i} className="rounded-xl border-2 border-line bg-panel px-4 py-3 text-center">
            <div className="text-3xl font-semibold">{c.c}</div>
            <div className={`text-xs font-bold uppercase tracking-wide ${roleColor[c.role]}`}>
              {roleName[c.role]}
            </div>
            <div className="text-sm text-muted">{c.gloss}</div>
          </div>
        ))}
      </div>
      <p className="max-w-prose text-lg leading-relaxed">{exercise.story}</p>
      <p className="mt-2 text-xs uppercase tracking-wide text-muted">
        {exercise.storyKind === "attested" ? "historical etymology" : "mnemonic — not the historical origin"}
      </p>
    </div>
  );
}

// ---------- pattern_card ----------
export function PatternCard({ exercise, onWire }: Props<"pattern_card">) {
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>Pattern</Instruction>
      <h3 className="mb-3 text-2xl font-bold text-gold">{exercise.title}</h3>
      <p className="mb-6 max-w-prose text-lg leading-relaxed">{exercise.explanation}</p>
      <div className="flex flex-col gap-4">
        {exercise.examples.map((ex, i) => (
          <div key={i} className="rounded-xl border-2 border-line bg-panel px-4 py-3">
            <SentenceLine sentence={ex} size="text-2xl" />
            <div className="mt-1 text-sm text-muted">{ex.en}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- sound_card ----------
/** Teach-before-test: how the word sounds, before anything drills it. */
export function SoundCard({ exercise, onWire }: Props<"sound_card">) {
  const { word, chars, note } = exercise;
  const tone = soleTone(word.p);
  const say = (pace: "normal" | "slow") =>
    void speak(pace === "slow" ? exercise.audioSlow : exercise.audio, word.t, pace);
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    say("normal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Instruction>New sound — listen, then say it out loud</Instruction>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="text-7xl font-bold leading-none">{word.t}</div>
        <div>
          {word.p && (
            <div className="text-4xl font-bold leading-tight">
              <Reading token={word} mode="pinyin" />
            </div>
          )}
          {word.z && (
            <div className="mt-1 text-xl">
              <Reading token={word} mode="zhuyin" stacked={false} />
            </div>
          )}
        </div>
      </div>

      {tone && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl border-2 border-line bg-panel px-3 py-1.5">
          <span className="text-2xl font-bold" style={{ color: toneColor(tone.n) }}>
            {tone.mark}
          </span>
          <span className="font-bold" style={{ color: toneColor(tone.n) }}>
            {tone.name}
          </span>
          <span className="text-sm text-muted">{tone.shape}</span>
        </div>
      )}

      {word.g && <p className="mt-4 text-2xl">{word.g}</p>}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          onClick={() => say("normal")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-5 py-3 text-lg font-bold"
        >
          🔊 Play
        </button>
        <button
          onClick={() => say("slow")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-4 py-3"
        >
          🐢 Slow
        </button>
      </div>

      {chars.length > 1 && (
        <div className="mt-6">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">
            character by character
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {chars.map((c, i) => (
              <div key={i} className="rounded-xl border-2 border-line bg-panel px-3.5 py-2 text-center">
                <div className="text-3xl font-semibold">{c.t}</div>
                <div className="text-sm">
                  <Reading token={c} mode="pinyin" />
                </div>
                {c.z && (
                  <div className="text-xs">
                    <Reading token={c} mode="zhuyin" stacked={false} />
                  </div>
                )}
                {c.g && <div className="mt-0.5 text-xs text-muted">{c.g}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {note && <p className="mt-5 max-w-prose text-sm text-gold">{note}</p>}
    </div>
  );
}

// ---------- listen_choice ----------
export function ListenChoice({ exercise, status, onWire }: Props<"listen_choice">) {
  const [choice, setChoice] = useState<number | null>(null);
  const say = (pace: "normal" | "slow") =>
    void speak(pace === "slow" ? exercise.audioSlow : exercise.audio, exercise.text, pace);
  useEffect(() => {
    say("normal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id]);
  useEffect(() => {
    onWire({
      ready: choice !== null,
      grade: () => ({
        correct: choice !== null && exercise.options[choice] === exercise.answer,
        correctAnswer: exercise.reveal ?? exercise.answer,
        detail: { given: choice !== null ? exercise.options[choice] : null },
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  return (
    <div>
      <Instruction>{exercise.prompt}</Instruction>
      <div className="mb-7 flex items-center gap-3">
        <button
          aria-label="Play audio"
          onClick={() => say("normal")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-6 py-4 text-2xl"
        >
          🔊
        </button>
        <button
          aria-label="Play slowly"
          onClick={() => say("slow")}
          className="btn3d rounded-2xl border-b-4 border-b-blue-900/70 bg-bluesoft px-4 py-4 text-lg"
        >
          🐢
        </button>
        {status !== "active" && (
          <span className="ml-1 text-2xl font-bold">{exercise.reveal ?? exercise.text}</span>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        {exercise.options.map((opt, i) => (
          <button
            key={i}
            disabled={status !== "active"}
            data-tile={i + 1}
            onClick={() => {
              setChoice(i);
              playSfx("tap");
            }}
            className={`btn3d rounded-xl border-2 border-b-4 px-4 py-3 text-left text-lg font-semibold ${
              choice === i ? "border-blue bg-bluesoft" : "border-line bg-panel"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

function TileFace({ token }: { token: Token }) {
  return <>{token.t}</>;
}

// ---------- dispatcher ----------
export function ExerciseView({
  exercise,
  status,
  onWire,
}: {
  exercise: Exercise;
  status: "active" | "correct" | "wrong";
  onWire: (w: Wire) => void;
}) {
  switch (exercise.type) {
    case "translate_to_zh":
      return <TranslateToZh exercise={exercise} status={status} onWire={onWire} />;
    case "translate_to_en":
      return <TranslateToEn exercise={exercise} status={status} onWire={onWire} />;
    case "listen_tiles":
      return <ListenTiles exercise={exercise} status={status} onWire={onWire} />;
    case "cloze":
      return <Cloze exercise={exercise} status={status} onWire={onWire} />;
    case "match_pairs":
      return <MatchPairs exercise={exercise} status={status} onWire={onWire} />;
    case "choice_gloss":
      return <ChoiceGloss exercise={exercise} status={status} onWire={onWire} />;
    case "choice_word":
      return <ChoiceWord exercise={exercise} status={status} onWire={onWire} />;
    case "write_char":
      return <WriteChar exercise={exercise} status={status} onWire={onWire} />;
    case "sound_card":
      return <SoundCard exercise={exercise} status={status} onWire={onWire} />;
    case "listen_choice":
      return <ListenChoice exercise={exercise} status={status} onWire={onWire} />;
    case "speak":
      return <Speak exercise={exercise} status={status} onWire={onWire} />;
    case "etym_card":
      return <EtymCard exercise={exercise} status={status} onWire={onWire} />;
    case "pattern_card":
      return <PatternCard exercise={exercise} status={status} onWire={onWire} />;
  }
}

/** Playing audio for feedback: replay the sentence on wrong/correct if present. */
export function exerciseAudio(e: Exercise): string | undefined {
  if ("sentence" in e) return e.sentence.audio;
  return undefined;
}

export function isCard(e: Exercise): boolean {
  return e.type === "etym_card" || e.type === "pattern_card" || e.type === "sound_card";
}

export function replayExercise(e: Exercise): void {
  if ("sentence" in e) playClip(e.sentence.audio);
  else if ("audio" in e && typeof e.audio === "string") playClip(e.audio);
}
