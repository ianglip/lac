// Teaching card for one radical: what it means, the shapes it takes, where it
// sits in a character, where it came from (attested forms, oldest first), and
// characters that carry it with the radical's strokes in gold.
import { useEffect } from "react";
import { speak } from "../../audio";
import { parsePosition, type Placed } from "../../modes/radicals/position";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import { earliestForm, EvolutionStrip } from "../Evolution";
import { RadicalChar } from "../Glyph";
import type { Props } from "./types";

/** A small square with the part the radical fills in gold. */
export function PlaceDiagram({ bars, size = 26 }: { bars: Placed["bars"]; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1 1" aria-hidden className="shrink-0 rounded-[3px] bg-panel2">
      {bars.map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill="var(--gold)" />
      ))}
      <rect x={0.02} y={0.02} width={0.96} height={0.96} fill="none" stroke="var(--line)" strokeWidth={0.04} />
    </svg>
  );
}

/** "氵 left · 氺 bottom" as diagrams; unknown wording is shown as written. */
export function Position({ text, radical }: { text: string; radical: string }) {
  const placed = parsePosition(text);
  if (!placed) return <span className="text-base">{text}</span>;
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-2">
      {placed.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-2">
          <PlaceDiagram bars={p.bars} />
          <span className="text-base">
            {p.form !== radical && <span className="mr-1 text-xl font-semibold text-gold">{p.form}</span>}
            {p.place}
          </span>
        </span>
      ))}
    </span>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{children}</h3>;
}

/** Origin text: attested unless the author marked it "Mnemonic: …". */
export function OriginNote({ note }: { note: string }) {
  const mnemonic = /^mnemonic:\s*/i.test(note);
  return (
    <>
      <p className="max-w-prose text-base leading-relaxed">{note.replace(/^mnemonic:\s*/i, "")}</p>
      <p className="mt-1 text-[11px] uppercase tracking-wide text-muted">
        {mnemonic ? "mnemonic — not the historical origin" : "historical etymology · Dong Chinese"}
      </p>
    </>
  );
}

export function RadicalCard({ exercise, onWire }: Props<"radical_card">) {
  const phonetics = useSettings((s) => s.phonetics);
  useEffect(() => {
    onWire({ ready: true, grade: () => ({ correct: true, detail: { card: true } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const e = exercise;
  const hasForms = earliestForm(e.forms) !== null;
  return (
    <div className="rise">
      <div className="mb-4 flex items-center justify-between text-sm font-bold text-muted">
        <span>
          Radical {e.n}
          {e.strokes ? ` · ${e.strokes} stroke${e.strokes === 1 ? "" : "s"}` : ""}
        </span>
        <button
          aria-label="Hear it"
          onClick={() => void speak(undefined, e.radical)}
          className="btn3d rounded-xl border-2 border-line bg-panel px-3 py-1 text-base"
        >
          🔊
        </button>
      </div>

      <div className="mb-6 flex items-end gap-4">
        <div className="text-8xl font-bold leading-none">{e.radical}</div>
        <div className="min-w-0 pb-1">
          {e.variants.length > 0 && (
            <div className="mb-1 flex items-baseline gap-2">
              <span className="text-xs text-muted">also</span>
              <span className="text-4xl font-semibold leading-none text-gold">{e.variants.join(" ")}</span>
            </div>
          )}
          <Reading token={{ t: e.radical, p: e.p, z: e.z }} mode={phonetics} className="text-lg" />
          <div className="text-2xl font-extrabold leading-tight">{e.meaning}</div>
        </div>
      </div>

      {e.position && (
        <section className="mb-6">
          <Label>Where it usually sits</Label>
          <Position text={e.position} radical={e.radical} />
        </section>
      )}

      {(hasForms || e.note) && (
        <section className="mb-6">
          <Label>Where it came from</Label>
          {hasForms && (
            <div className="mb-3 overflow-x-auto rounded-2xl border-2 border-line bg-panel px-2 py-3">
              <EvolutionStrip c={e.radical} forms={e.forms} size={56} />
            </div>
          )}
          {e.note && <OriginNote note={e.note} />}
        </section>
      )}

      {e.examples.length > 0 && (
        <section>
          <Label>In characters</Label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {e.examples.map((ex, i) => (
              <button
                key={i}
                onClick={() => void speak(undefined, ex.char.t)}
                className="flex flex-col items-center rounded-xl border-2 border-line bg-panel px-1 py-2 text-center"
              >
                <RadicalChar c={ex.char.t} size={64} />
                <Reading token={ex.char} mode={phonetics} className="mt-1 text-sm" />
                {ex.char.g && <span className="line-clamp-2 text-xs leading-tight text-muted">{ex.char.g}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
