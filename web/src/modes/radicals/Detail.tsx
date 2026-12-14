// One radical in full: its forms, where it sits, where it came from, and
// every character the app files under it, grouped by level.
import { useEffect, useMemo, useState } from "react";
import { speak } from "../../audio";
import { earliestForm, EvolutionStrip } from "../../components/Evolution";
import { Label, OriginNote, Position } from "../../components/exercises/RadicalCard";
import { RadicalChar as HighlightedChar } from "../../components/Glyph";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { Nav } from "../../nav";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import { loadDetail, type RadicalChar, type RadicalDetail, type RadicalRow } from "./api";

const STATE_NAME = ["Not met yet", "Learning", "Known"] as const;
const STATE_TONE = ["text-muted", "text-gold", "text-green"] as const;

export function Detail({
  n,
  rows,
  nav,
  busy,
  onBack,
  onOpen,
  onDrill,
}: {
  n: number;
  /** Every radical, for stepping to the previous / next Kangxi number. */
  rows: RadicalRow[];
  nav: Nav;
  busy: boolean;
  onBack: () => void;
  onOpen: (n: number) => void;
  onDrill: (n: number) => void;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const [d, setD] = useState<RadicalDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<RadicalChar | null>(null);

  // A different radical clears the page at once; a refresh of the same one keeps it up until the new data lands.
  useEffect(() => setD(null), [n]);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    setPicked(null);
    loadDetail(n)
      .then((res) => alive && setD(res))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // `rows` is replaced when the overview reloads after a session: reload the state shown here too.
  }, [n, rows]);

  // Escape goes back; ← → step through the Kangxi order.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") {
        if (picked) setPicked(null);
        else onBack();
      } else if (e.key === "ArrowLeft" && n > 1) onOpen(n - 1);
      else if (e.key === "ArrowRight" && n < rows.length) onOpen(n + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, rows.length, picked, onBack, onOpen]);

  const groups = useMemo(() => {
    const by = new Map<number, RadicalChar[]>();
    for (const ch of d?.chars ?? []) by.set(ch.band, [...(by.get(ch.band) ?? []), ch]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]);
  }, [d]);

  const row = rows.find((r) => r.n === n);
  const title = row ? `${row.c} ${row.meaning}` : "Radical";
  const step = (
    <span className="flex gap-1">
      <button
        aria-label="Previous radical"
        disabled={n <= 1}
        onClick={() => onOpen(n - 1)}
        className="rounded-lg border-2 border-line bg-panel px-2.5 py-1 text-lg disabled:opacity-40"
      >
        ‹
      </button>
      <button
        aria-label="Next radical"
        disabled={n >= rows.length}
        onClick={() => onOpen(n + 1)}
        className="rounded-lg border-2 border-line bg-panel px-2.5 py-1 text-lg disabled:opacity-40"
      >
        ›
      </button>
    </span>
  );

  if (failed) {
    return (
      <Screen>
        <ScreenHeader title={title} onBack={onBack} right={step} />
        <p className="text-muted">Could not load this radical.</p>
      </Screen>
    );
  }
  if (!d) {
    return (
      <Screen>
        <ScreenHeader title={title} onBack={onBack} right={step} />
        <p className="text-muted">…</p>
      </Screen>
    );
  }

  const hasForms = earliestForm(d.forms ?? undefined) !== null;
  return (
    <Screen>
      <ScreenHeader title={title} onBack={onBack} right={step} />

      <div className="mb-5 flex items-end gap-4">
        <button
          aria-label="Hear it"
          onClick={() => void speak(undefined, d.c)}
          className="text-8xl font-bold leading-none"
        >
          {d.c}
        </button>
        <div className="min-w-0 pb-1">
          {d.variants.length > 0 && (
            <div className="mb-1 flex items-baseline gap-2">
              <span className="text-xs text-muted">also</span>
              <span className="text-4xl font-semibold leading-none text-gold">{d.variants.join(" ")}</span>
            </div>
          )}
          <Reading token={{ t: d.c, p: d.p ?? undefined, z: d.z ?? undefined }} mode={phonetics} className="text-lg" />
          <div className="text-2xl font-extrabold leading-tight">{d.meaning}</div>
        </div>
      </div>

      <p className="mb-5 text-sm text-muted">
        Kangxi {d.n}
        {d.strokes ? ` · ${d.strokes} stroke${d.strokes === 1 ? "" : "s"}` : ""} · path #{d.rank + 1} (set {d.set + 1}) ·{" "}
        <span className={STATE_TONE[d.state]}>{STATE_NAME[d.state]}</span>
        {d.due && <span className="text-blue"> · due</span>}
      </p>

      <button
        disabled={busy}
        onClick={() => onDrill(d.n)}
        className="btn3d mb-7 w-full rounded-2xl border-greenedge bg-green px-4 py-3 text-base font-extrabold uppercase tracking-wide text-bg"
      >
        {busy ? "…" : "Drill this radical"}
      </button>

      {d.term && (
        <section className="mb-6">
          <Label>Called</Label>
          <button onClick={() => void speak(undefined, d.term!.split(" ")[0]!)} className="text-xl font-semibold">
            {d.term.split(" ").join(" · ")} <span className="text-base">🔊</span>
          </button>
        </section>
      )}

      {d.position && (
        <section className="mb-6">
          <Label>Where it usually sits</Label>
          <Position text={d.position} radical={d.c} />
        </section>
      )}

      {d.area && (
        <section className="mb-6">
          <Label>A character with it is probably about</Label>
          <p className="text-lg font-semibold">{d.area}</p>
        </section>
      )}

      {d.twins.length > 0 && (
        <section className="mb-6">
          <Label>Same shape, different radical</Label>
          <div className="flex flex-wrap gap-2">
            {d.twins.map((t) => (
              <button
                key={t.n}
                onClick={() => onOpen(t.n)}
                className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-left"
              >
                <span className="mr-2 text-2xl font-semibold">{t.c}</span>
                <span className="text-sm text-muted">{t.meaning}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {(hasForms || d.hint) && (
        <section className="mb-6">
          <Label>Where it came from</Label>
          {hasForms && (
            <div className="mb-3 overflow-x-auto rounded-2xl border-2 border-line bg-panel px-2 py-3">
              <EvolutionStrip c={d.c} forms={d.forms ?? undefined} size={72} />
            </div>
          )}
          {d.hint && <OriginNote note={d.hint} />}
          {hasForms && (
            <p className="mt-1 text-[11px] uppercase tracking-wide text-muted">
              attested forms · 小學堂, Academia Sinica · tap one for its other variants
            </p>
          )}
        </section>
      )}

      <section className={picked ? "pb-44" : ""}>
        <Label>
          Characters filed under it · {d.chars.length}
          {d.chars.length > 0 && " · by TOCFL level, tap one"}
        </Label>
        {d.chars.length === 0 && <p className="text-muted">None among the app's characters.</p>}
        {groups.map(([band, list]) => (
          <div key={band} className="mb-4">
            <div className="mb-1.5 text-sm font-bold">
              Level {band} <span className="font-normal text-muted">· {list.length}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {list.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => {
                    setPicked(ch);
                    void speak(undefined, ch.t);
                  }}
                  className={`flex flex-col items-center rounded-xl border-2 px-1 py-1.5 text-center ${
                    picked?.id === ch.id ? "border-blue bg-bluesoft" : "border-line bg-panel"
                  }`}
                >
                  <Reading
                    token={{ t: ch.t, p: ch.p ?? undefined, z: ch.z ?? undefined }}
                    mode={phonetics}
                    stacked={false}
                    className="text-[11px] leading-tight"
                  />
                  <span className="text-3xl font-semibold leading-tight">{ch.t}</span>
                  <span className="line-clamp-1 w-full text-[11px] leading-tight text-muted">{ch.g}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      {picked && (
        <div className="rise fixed inset-x-0 bottom-0 z-10 border-t-2 border-line bg-panel">
          <div className="mx-auto flex w-full max-w-2xl items-center gap-4 px-5 py-3">
            <HighlightedChar c={picked.t} size={96} />
            <div className="min-w-0 flex-1">
              <Reading
                token={{ t: picked.t, p: picked.p ?? undefined, z: picked.z ?? undefined }}
                mode={phonetics}
                className="text-base"
              />
              <div className="text-lg font-semibold leading-snug">{picked.g}</div>
              <div className="text-sm text-muted">
                {picked.as && picked.as !== d.c ? (
                  <>
                    <span className="text-gold">{picked.as}</span> is {d.c} {d.meaning}
                  </>
                ) : (
                  <>
                    <span className="text-gold">{d.c}</span> {d.meaning}
                  </>
                )}
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => void speak(undefined, picked.t)}
                  className="rounded-lg border-2 border-line bg-panel2 px-3 py-1 text-sm"
                >
                  🔊
                </button>
                <button
                  onClick={() => nav.go({ name: "origins", char: picked.t })}
                  className="rounded-lg border-2 border-line bg-panel2 px-3 py-1 text-sm font-bold"
                >
                  Origin →
                </button>
              </div>
            </div>
            <button aria-label="Close" onClick={() => setPicked(null)} className="self-start text-xl text-muted">
              ✕
            </button>
          </div>
        </div>
      )}
    </Screen>
  );
}
