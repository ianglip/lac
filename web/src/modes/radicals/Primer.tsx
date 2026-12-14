// What a radical is, in four lines and four live examples. Shown on top of
// the path until dismissed; the ? in the header brings it back.
import { RadicalChar } from "../../components/Glyph";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import type { PrimerExample } from "./api";

export function Primer({ examples, onClose }: { examples: PrimerExample[]; onClose: () => void }) {
  const phonetics = useSettings((s) => s.phonetics);
  return (
    <section className="rise mb-6 rounded-2xl border-2 border-gold/60 bg-panel p-4">
      <h2 className="mb-3 text-lg font-extrabold">Radicals in 30 seconds</h2>
      <ol className="mb-4 space-y-2 text-base leading-snug">
        <li>
          <b>1.</b> Every character is filed under one of 214 <b>radicals</b> (部首) — the part a dictionary sorts it by.
        </li>
        <li>
          <b>2.</b> Most characters are a <span className="text-gold">meaning part</span> plus a sound part. The radical
          is usually the meaning part.
        </li>
      </ol>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {examples.map((ex) => (
          <div key={ex.char.t} className="rounded-xl border-2 border-line bg-bg px-2 py-2 text-center">
            <RadicalChar c={ex.char.t} size={72} />
            <div className="text-sm">
              <Reading token={ex.char} mode={phonetics} stacked={false} />
              {ex.char.g && <span className="text-muted"> · {ex.char.g}</span>}
            </div>
            <div className="mt-1 text-xs leading-tight text-muted">
              <span className="text-base font-semibold text-gold">{ex.form}</span> {ex.meaning}
              {ex.sound && (
                <>
                  {" "}
                  + <span className="text-base text-ink">{ex.sound}</span> sound
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <ol className="mb-4 space-y-2 text-base leading-snug" start={3}>
        <li>
          <b>3.</b> A radical changes shape to fit its place:{" "}
          {examples
            .filter((ex) => ex.form !== ex.radical)
            .map((ex, i) => (
              <span key={ex.radical}>
                {i > 0 && ", "}
                {ex.radical} → <span className="font-semibold text-gold">{ex.form}</span>
              </span>
            ))}
          .
        </li>
        <li>
          <b>4.</b> So a new character is never a blank: find the radical, guess what it is about, and let the rest hint
          at the sound.
        </li>
      </ol>
      <button
        onClick={onClose}
        className="btn3d rounded-xl border-2 border-line bg-panel2 px-5 py-2 text-sm font-extrabold uppercase tracking-wide"
      >
        Got it
      </button>
    </section>
  );
}
