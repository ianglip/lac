// Hanzi guide: type any character(s) → stroke-order guide UI with animation,
// tracing, readings, components, and example words. Drill button builds a
// writing-practice pack.
import { useEffect, useState } from "react";
import type { Forms, Pack } from "../../shared/schemas";
import { api } from "./api";
import { EvolutionStrip } from "./components/Evolution";
import { CharGuide } from "./components/WriteChar";
import { Reading } from "./reading";
import { isRole, ROLE_NAME } from "./roles";
import { useSettings } from "./store";

type CharInfo = {
  char: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  components: Array<{ trad: string; gloss: string | null; role: string | null }>;
  words: Array<{ trad: string; pinyin: string | null; gloss: string | null; known: number }>;
  simp?: string | null;
  etym?: { type?: string; hint?: string; forms?: Forms } | null;
};

const HAN = /[㐀-鿿]/;

export function HanziView({
  initial,
  onDrill,
  onExit,
}: {
  initial?: string;
  onDrill: (packId: number, pack: Pack) => void;
  onExit: () => void;
}) {
  const [input, setInput] = useState(initial ?? "");
  const [chars, setChars] = useState<string[]>(() =>
    initial ? [...new Set([...initial].filter((c) => HAN.test(c)))].slice(0, 8) : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function show() {
    setChars([...new Set([...input].filter((c) => HAN.test(c)))].slice(0, 8));
  }

  async function buildPractice(chars: string | undefined) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ empty?: true; id?: number; data?: Pack }>("/api/hanzi/practice", {
        method: "POST",
        body: JSON.stringify(chars ? { chars } : {}),
      });
      if (res.empty || !res.id || !res.data) {
        setError("Nothing to practice yet — learn some words first.");
        return;
      }
      onDrill(res.id, res.data);
    } catch {
      setError("Couldn't build the practice session.");
    } finally {
      setBusy(false);
    }
  }

  const drill = () => buildPractice(chars.join(""));
  const drillRecent = () => buildPractice(undefined);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-6 flex items-center gap-4">
        <button onClick={onExit} aria-label="Back" className="text-2xl text-muted hover:text-ink">
          ←
        </button>
        <h1 className="text-2xl font-extrabold">Hanzi</h1>
      </header>

      <div className="mb-6 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && show()}
          placeholder="Type or paste characters — e.g. 漢堡"
          autoFocus
          className="flex-1 rounded-2xl border-2 border-line bg-panel px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-green"
        />
        <button
          onClick={show}
          className="btn3d rounded-2xl border-b-4 border-greenedge bg-green px-5 py-3 font-extrabold text-bg"
        >
          Show
        </button>
      </div>

      {chars.length > 0 ? (
        <button
          onClick={() => void drill()}
          disabled={busy}
          className="btn3d mb-6 rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
        >
          ✍ Drill {chars.length === 1 ? chars[0] : `these ${chars.length}`} stroke by stroke
        </button>
      ) : (
        <button
          onClick={() => void drillRecent()}
          disabled={busy}
          className="btn3d mb-6 rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
        >
          ✍ Drill the characters of my recent words
        </button>
      )}
      {error && <p className="mb-4 text-red">{error}</p>}

      <div className="flex flex-col gap-6">
        {chars.map((c) => (
          <CharCard key={c} char={c} />
        ))}
      </div>
    </div>
  );
}

function CharCard({ char }: { char: string }) {
  const [info, setInfo] = useState<CharInfo | null>(null);
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    api<CharInfo>(`/api/char/${encodeURIComponent(char)}`)
      .then(setInfo)
      .catch(() => {});
  }, [char]);

  return (
    <div className="rounded-2xl border-2 border-line bg-panel2/40 p-5">
      <div className="flex flex-wrap items-start gap-6">
        <CharGuide char={char} />
        <div className="min-w-48 flex-1">
          <div className="mb-1 flex items-baseline gap-3">
            <span className="text-4xl font-bold">{char}</span>
            {info && (
              <Reading
                token={{ t: char, p: info.pinyin ?? undefined, z: info.zhuyin ?? undefined }}
                mode={phonetics === "off" ? "pinyin" : phonetics}
                className="text-lg"
              />
            )}
          </div>
          {info?.gloss && <p className="mb-3 text-muted">{info.gloss}</p>}
          {info && info.components.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {info.components.map((k, i) => (
                <span
                  key={i}
                  className="rounded-lg border-2 border-line bg-panel px-2.5 py-1 text-sm"
                  title={k.role ?? undefined}
                >
                  <span className="mr-1.5 text-lg font-semibold">{k.trad}</span>
                  <span className="text-muted">
                    {isRole(k.role) ? `${ROLE_NAME[k.role]} · ` : ""}
                    {k.gloss ?? ""}
                  </span>
                </span>
              ))}
            </div>
          )}
          {info && info.words.length > 0 && (
            <div className="text-sm text-muted">
              Seen in:{" "}
              {info.words.map((w, i) => (
                <span key={i}>
                  <span className="font-semibold text-ink">{w.trad}</span>
                  {w.gloss ? ` ${w.gloss}` : ""}
                  {i < info.words.length - 1 ? " · " : ""}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {info?.etym && (info.etym.forms || info.etym.hint) && (
        <div className="mt-5 border-t-2 border-line pt-4">
          <EvolutionStrip c={char} forms={info.etym.forms} simp={info.simp ?? undefined} size={72} note />
          {info.etym.hint && (
            <>
              <p className="mt-3 max-w-prose leading-relaxed">{info.etym.hint}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-muted">
                historical etymology · Dong Chinese (CC BY-SA 4.0) · forms: Academia Sinica 小學堂 (CC0)
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
