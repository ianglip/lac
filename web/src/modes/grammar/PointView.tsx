// One grammar point in full: structure, explanation, examples, and the buttons
// to practise it or to overrule the diagnostic.
import { useEffect, useState } from "react";
import { api } from "../../api";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SentenceLine, TokenHint } from "../../components/SentenceLine";
import type { PointDetail, PointSummary, Rich } from "./types";
import { STAGE_LABEL, STATUS_BG, STATUS_LABEL, STATUS_TEXT } from "./types";

/** Prose with Chinese words in it: each word carries its reading and opens its gloss on tap. */
function RichText({ parts, size }: { parts: Rich; size: string }) {
  return (
    <>
      {parts.map((part, i) =>
        typeof part === "string" ? (
          <span key={i}>{part}</span>
        ) : (
          // Sit the character on the text line: the reading rides above it.
          <span key={i} className="mx-0.5 inline-flex align-bottom">
            <TokenHint token={part} size={size} />
          </span>
        ),
      )}
    </>
  );
}

export function PointView({
  point,
  busy,
  onBack,
  onPractise,
  onMark,
}: {
  point: PointSummary;
  busy: boolean;
  onBack: () => void;
  onPractise: () => void;
  onMark: (status: "solid" | "missing") => void;
}) {
  const [detail, setDetail] = useState<PointDetail | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setDetail(null);
    setError(false);
    api<PointDetail>(`/api/grammar/point/${point.key}`)
      .then(setDetail)
      .catch(() => setError(true));
  }, [point.key]);

  const status = point.status ?? "unknown";
  return (
    <>
      <ScreenHeader
        title={point.title ?? point.zh}
        onBack={onBack}
        right={
          <span className={`flex items-center gap-2 text-sm font-bold ${STATUS_TEXT[status]}`}>
            <span className={`h-3 w-3 rounded-full ${STATUS_BG[status]}`} />
            {point.status ? STATUS_LABEL[point.status] : "Untested"}
          </span>
        }
      />
      <p className="-mt-3 mb-5 text-sm text-muted">
        TBCL {point.n} · {STAGE_LABEL[point.stage]} · {point.zh}
        {point.duo && <> · {point.duo === "met" ? "Duolingo has probably covered it" : "probably new after Duolingo"}</>}
        {point.status && !point.tested && " · status assumed, not tested"}
      </p>

      {error && <p className="text-red">Couldn't load this point.</p>}
      {!detail && !error && <p className="text-muted">…</p>}
      {detail && (
        <>
          <div className="mb-4 rounded-xl border-2 border-gold/50 bg-panel px-4 py-3 text-xl font-bold leading-loose text-gold">
            {detail.rich ? <RichText parts={detail.rich.structure} size="text-2xl" /> : detail.structure}
          </div>
          <p className="mb-6 max-w-prose text-lg leading-loose">
            {detail.rich ? <RichText parts={detail.rich.explanation} size="text-xl" /> : detail.explanation}
          </p>
          <div className="mb-6 flex flex-col gap-3">
            {detail.sentences.map((s, i) => (
              <div key={i} className="rounded-xl border-2 border-line bg-panel px-4 py-3">
                <SentenceLine sentence={s} size="text-2xl" />
                <div className="mt-1 text-sm text-muted">{s.en}</div>
              </div>
            ))}
          </div>
          <div className="mt-auto flex flex-col gap-3 pb-2">
            <button
              onClick={onPractise}
              disabled={busy}
              className="btn3d rounded-2xl border-greenedge bg-green px-4 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg"
            >
              Practise · {detail.practice} questions
            </button>
            {point.status === "solid" ? (
              <button onClick={() => onMark("missing")} disabled={busy} className="py-1 text-sm text-muted underline">
                Not solid after all — put it back on my gap list
              </button>
            ) : (
              <button onClick={() => onMark("solid")} disabled={busy} className="py-1 text-sm text-muted underline">
                I know this — mark it solid
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
