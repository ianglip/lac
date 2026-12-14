// The explorer: search any character, then see it in full — the strip from
// oracle bone to today, every attested variant with its era and source
// inscription, the parts it was built from, and common words that use it.
import { useEffect, useRef, useState } from "react";
import { ANCIENT_FORMS, type AncientForm } from "../../../../shared/schemas";
import { speak } from "../../audio";
import { earliestForm, EvolutionStrip } from "../../components/Evolution";
import { AncientGlyph, FORM_NAME } from "../../components/Glyph";
import { Reading } from "../../reading";
import { ROLE_COLOR, ROLE_NAME } from "../../roles";
import { useSettings } from "../../store";
import { getChar, search, TYPE_NAME, type Brief, type CharDetail, type GlyphInfo } from "./api";

const HAN = /[㐀-鿿]/;

// ───────────────────────── search ─────────────────────────

export function Search({ onOpen, visible }: { onOpen: (c: string) => void; visible: () => boolean }) {
  const phonetics = useSettings((s) => s.phonetics);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ q: string; results: Brief[]; starters: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    const query = q.trim();
    const t = setTimeout(
      () => {
        search(query)
          .then((r) => alive && (setHits({ q: query, results: r.results, starters: !!r.starters }), setFailed(false)))
          .catch(() => alive && setFailed(true));
      },
      query ? 180 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  // "/" jumps to the search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || !visible() || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  function submit() {
    const first = hits?.q === q.trim() ? hits.results[0] : undefined;
    const typed = [...q].find((ch) => HAN.test(ch));
    if (typed) onOpen(typed);
    else if (first) onOpen(first.c);
  }

  return (
    <div>
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="字, pinyin or English — 馬, ma, horse"
        enterKeyHint="search"
        className="mb-4 w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-gold"
      />
      {failed && <p className="text-red">Search failed.</p>}
      {hits && hits.results.length === 0 && <p className="text-muted">Nothing found for “{hits.q}”.</p>}
      {hits?.starters && <p className="mb-2 text-xs uppercase tracking-wide text-muted">Start with these</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {hits?.results.map((r) => {
          const oldest = earliestForm(r.forms);
          return (
            <button
              key={r.c}
              onClick={() => onOpen(r.c)}
              className="btn3d flex flex-col items-center rounded-xl border-2 border-b-4 border-line bg-panel px-1 py-2"
            >
              <div className="flex items-center gap-1.5">
                {oldest ? (
                  <AncientGlyph c={r.c} form={oldest} size={44} />
                ) : (
                  <span className="inline-flex h-11 w-11 items-center justify-center text-muted">—</span>
                )}
                <span className="text-3xl font-semibold leading-none">{r.c}</span>
              </div>
              <Reading token={{ t: r.c, p: r.p ?? undefined, z: r.z ?? undefined }} mode={phonetics} stacked={false} className="mt-1 text-xs" />
              <span className="line-clamp-1 text-xs text-muted">{r.g}</span>
              <span className={`text-[10px] ${oldest === "oracle" ? "text-gold" : "text-muted"}`}>
                {oldest ? FORM_NAME[oldest].zh : "no ancient form"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ───────────────────────── one character ─────────────────────────

export function CharPage({
  char,
  onOpen,
  onStartSet,
  onStrokes,
}: {
  char: string;
  onOpen: (c: string) => void;
  onStartSet: (setId: string) => void;
  onStrokes: (c: string) => void;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const [d, setD] = useState<CharDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState<GlyphInfo | null>(null);

  useEffect(() => {
    let alive = true;
    setD(null);
    setFailed(false);
    setZoom(null);
    getChar(char)
      .then((r) => alive && setD(r))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [char]);

  if (failed) return <p className="text-red">Couldn't load {char}.</p>;
  if (!d) return <p className="text-muted">…</p>;

  const token = { t: d.char, p: d.p ?? undefined, z: d.z ?? undefined };
  const known = d.id !== null;
  const byForm = ANCIENT_FORMS.map((f) => ({ form: f, list: d.glyphs.filter((g) => g.form === f) })).filter((x) => x.list.length > 0);

  return (
    <div className="rise">
      {/* who it is */}
      <div className="mb-4 flex items-center gap-4">
        <button
          onClick={() => void speak(undefined, d.char)}
          aria-label="Play audio"
          className="text-7xl font-bold leading-none"
          title="Hear it"
        >
          {d.char}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xl">
            <Reading token={token} mode={phonetics} stacked={false} />
            {(d.p || d.z) && (
              <button onClick={() => void speak(undefined, d.char)} aria-label="Play audio" className="text-base">
                🔊
              </button>
            )}
          </div>
          <div className="text-xl font-semibold leading-snug">{d.meaning || (known ? "" : "Not in the app's data")}</div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
            {d.type && (
              <span className="text-gold">
                {TYPE_NAME[d.type].zh} {TYPE_NAME[d.type].en}
              </span>
            )}
            {d.radical && d.radical.c !== d.char && (
              <button onClick={() => onOpen(d.radical!.c)} className="underline decoration-dotted underline-offset-2">
                radical {d.radical.c} {d.radical.meaning}
              </button>
            )}
            {d.strokes && <span>{d.strokes} strokes</span>}
            {d.simp && (
              <span>
                simplified <span className="text-sm text-ink">{d.simp}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* the strip */}
      <div className="rounded-2xl border-2 border-line bg-panel2/40 px-2 py-4">
        <EvolutionStrip
          c={d.char}
          forms={d.forms}
          simp={d.simp ?? undefined}
          size={92}
          note
          onPick={(form, n) => setZoom(d.glyphs.find((g) => g.form === form && g.n === n) ?? null)}
        />
      </div>

      {/* origin */}
      {d.hint && (
        <section className="mt-5">
          <p className="max-w-prose text-lg leading-relaxed">{d.hint}</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-muted">historical etymology</p>
        </section>
      )}
      {!d.hint && known && <p className="mt-5 text-muted">No origin on record for this character.</p>}

      {/* parts */}
      {d.parts.length > 0 && (
        <Section title="Built from">
          <div className="flex flex-col gap-2">
            {d.parts.map((p, i) => {
              const old = earliestForm(p.forms);
              return (
                <button
                  key={i}
                  disabled={!p.open}
                  onClick={() => onOpen(p.c)}
                  className="btn3d flex items-center gap-3 rounded-xl border-2 border-b-4 border-line bg-panel px-3 py-2 text-left disabled:opacity-100"
                >
                  {old && p.open && <AncientGlyph c={p.c} form={old} size={44} />}
                  <span className="text-4xl font-semibold leading-none">{p.c}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`text-xs font-bold uppercase tracking-wide ${ROLE_COLOR[p.role]}`}>{ROLE_NAME[p.role]}</span>
                    {p.g && <span className="ml-2 text-sm">{p.g}</span>}
                    {p.note && <span className="block text-sm leading-snug text-muted">{p.note}</span>}
                  </span>
                  {p.open && <span className="text-muted">›</span>}
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* gallery */}
      {byForm.length > 0 && (
        <Section title="Every form on record">
          <div className="flex flex-col gap-4">
            {byForm.map(({ form, list }) => (
              <div key={form}>
                <div className="mb-2 flex items-baseline gap-2">
                  <span className={`font-bold ${form === d.oldest ? "text-gold" : ""}`}>{FORM_NAME[form].zh}</span>
                  <span className="text-sm text-muted">
                    {FORM_NAME[form].en} · {FORM_NAME[form].era}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {list.map((g) => (
                    <button
                      key={g.n}
                      onClick={() => setZoom(g)}
                      className="flex flex-col items-center rounded-xl border-2 border-line bg-panel px-1 py-2"
                    >
                      <AncientGlyph c={d.char} form={form} n={g.n} size={84} />
                      <span className="mt-1 text-center text-[11px] leading-tight">{eraShort(g.era)}</span>
                      <span className="line-clamp-2 text-center text-[11px] leading-tight text-muted">{g.note}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* where it is a part */}
      {d.usedIn.length > 0 && (
        <Section title={`Characters built from ${d.char}`}>
          <div className="flex flex-wrap gap-2">
            {d.usedIn.map((c) => (
              <button
                key={c}
                onClick={() => onOpen(c)}
                className="btn3d rounded-xl border-2 border-b-4 border-line bg-panel px-3 py-1.5 text-2xl font-semibold"
              >
                {c}
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* words */}
      {d.words.length > 0 && (
        <Section title="Common words">
          <div className="flex flex-col gap-1.5">
            {d.words.map((w) => (
              <button
                key={w.id}
                onClick={() => void speak(undefined, w.t)}
                className="flex items-center gap-3 rounded-xl border-2 border-line bg-panel px-3 py-2 text-left"
              >
                <span className="inline-flex min-w-[4.5rem] flex-col items-start">
                  <Reading token={{ t: w.t, p: w.p ?? undefined, z: w.z ?? undefined }} mode={phonetics} stacked={false} className="text-xs" />
                  <span className="text-2xl font-semibold leading-tight">{w.t}</span>
                </span>
                <span className="min-w-0 flex-1 text-sm text-muted">{w.g}</span>
                <span className="text-sm">🔊</span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* actions */}
      <div className="mt-6 flex flex-wrap gap-3">
        {d.set && (
          <button
            onClick={() => onStartSet(d.set!.id)}
            className="btn3d flex-1 rounded-2xl border-b-4 border-b-amber-700 bg-gold px-4 py-3 font-extrabold text-bg"
          >
            Learn its set · {TYPE_NAME[d.set.stage].zh} {d.set.n}
          </button>
        )}
        {HAN.test(d.char) && (
          <button
            onClick={() => onStrokes(d.char)}
            className="btn3d flex-1 rounded-2xl border-2 border-b-4 border-line bg-panel px-4 py-3 font-extrabold"
          >
            ✍ Stroke order
          </button>
        )}
      </div>

      {zoom && <Zoom char={d.char} glyph={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{title}</h2>
      {children}
    </section>
  );
}

/** "Early Western Zhou (~1000 BC)" stays; a bare "(~1250-1000 BC)" loses its brackets. */
function eraShort(era: string | null): string {
  if (!era) return "";
  return era.replace(/^\((.*)\)$/, "$1");
}

/** One attested form, large, with where it was found. */
function Zoom({ char, glyph, onClose }: { char: string; glyph: GlyphInfo; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const name = FORM_NAME[glyph.form as AncientForm];
  return (
    <div data-origins-zoom className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6" onClick={onClose}>
      <div className="w-full max-w-xs rounded-2xl border-2 border-line bg-panel p-5 text-center" onClick={(e) => e.stopPropagation()}>
        <AncientGlyph c={char} form={glyph.form} n={glyph.n} size={232} />
        <div className="mt-3 text-lg font-bold">
          {char} · <span className="text-gold">{name.zh}</span> {name.en}
        </div>
        <div className="text-sm">{eraShort(glyph.era) || name.era}</div>
        {glyph.note && <div className="mt-1 text-sm text-muted">Source inscription: {glyph.note}</div>}
        <button
          onClick={onClose}
          className="btn3d mt-4 w-full rounded-xl border-2 border-b-4 border-line bg-panel2 px-4 py-2 font-bold"
        >
          Close
        </button>
      </div>
    </div>
  );
}
