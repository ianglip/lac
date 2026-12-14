// Bridge tab: from the simplified forms you know to the traditional ones.
// Part conversions, real words that differ, and one-to-many characters.
import { useState } from "react";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import type { ConvRow, MultiRow, Overview, Play } from "./types";
import { Dot, Go, MoreButton, NextLine, Step } from "./ui";

const SHOWN_CONV = 8;
const SHOWN_MULTI = 6;

/** Started rows (met, not yet known) float to the top of the short list. */
function shortList<T>(rows: T[], started: T[], n: number, all: boolean): T[] {
  if (all) return rows;
  return [...new Set([...started, ...rows])].slice(0, Math.max(n, Math.min(started.length, n * 2)));
}

export function BridgeTab({ data, busy, play }: { data: Overview["bridge"]; busy: string | null; play: Play }) {
  return (
    <div className="flex flex-col gap-4">
      <Step n={1} title="Conversions" tally={data.conversions}>
        <p className="mb-3 text-sm text-muted">One simplified part, one traditional part — learn it once, read it everywhere.</p>
        <NextLine items={data.conversions.next} />
        <Go label="Learn next" hint="1" busy={busy === "conv"} onClick={() => play("conv")} />
        <Conversions rows={data.conversions.all} play={play} />
      </Step>

      <Step n={2} title="Real words" tally={data.words}>
        <p className="mb-3 text-sm text-muted">Commonest words whose traditional form differs from what you know.</p>
        <NextLine items={data.words.next} />
        <Go label="Bridge words" hint="2" busy={busy === "bwords"} onClick={() => play("bwords")} />
      </Step>

      <Step n={3} title="One simplified, several traditional" tally={data.multi}>
        <p className="mb-3 text-sm text-muted">发 is 發 in 發現 but 髮 in 頭髮. The word decides.</p>
        <NextLine items={data.multi.next} />
        <Go label="Drill next" hint="3" busy={busy === "multi"} onClick={() => play("multi")} />
        <Groups groups={data.multi.groups} play={play} />
      </Step>
    </div>
  );
}

function Conversions({ rows, play }: { rows: ConvRow[]; play: Play }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = shortList(rows, rows.filter((r) => r.state === 1), SHOWN_CONV, all);
  const size = (label: string) => ([...label].length > 2 ? "text-base" : "text-2xl");
  return (
    <>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map((r) => (
          <button
            key={`${r.simp}>${r.trad}`}
            onClick={() => play("conv", r.simp)}
            className="btn3d flex items-center gap-3 rounded-xl border-2 border-b-4 border-line bg-panel2 px-3 py-2 text-left"
          >
            <Dot state={r.state} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 font-semibold leading-snug">
                  <span className={`${size(r.simpLabel)} opacity-70`}>{r.simpLabel}</span>
                  <span className="mx-1.5 text-sm text-muted">→</span>
                  <span className={size(r.tradLabel)}>{r.tradLabel}</span>
                </span>
                <span className="ml-auto shrink-0 text-xs font-bold tabular-nums text-muted">×{r.uses}</span>
              </span>
              {r.g && <span className="block truncate text-sm text-muted">{r.g}</span>}
              {r.pairs.length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {r.pairs.slice(0, 4).map(([s, t]) => (
                    <span key={`${s}${t}`} className="rounded-md bg-panel px-1.5 py-0.5 text-sm">
                      <span className="opacity-70">{s}</span>
                      <span className="text-muted">→</span>
                      {t}
                    </span>
                  ))}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
      {rows.length > shown.length || all ? (
        <MoreButton open={all} total={rows.length} noun="conversions" onClick={() => setAll(!all)} />
      ) : null}
    </>
  );
}

function Groups({ groups, play }: { groups: MultiRow[]; play: Play }) {
  const phonetics = useSettings((s) => s.phonetics);
  const [all, setAll] = useState(false);
  const rows = groups.filter((g) => g.drillable);
  if (rows.length === 0) return null;
  const shown = shortList(rows, rows.filter((g) => g.state === 1), SHOWN_MULTI, all);
  return (
    <>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map((g) => (
          <button
            key={g.simp}
            onClick={() => play("multi", g.simp)}
            className="btn3d flex items-center gap-3 rounded-xl border-2 border-b-4 border-line bg-panel2 px-3 py-2 text-left"
          >
            <span className="shrink-0 text-3xl font-semibold leading-none opacity-70">{g.simp}</span>
            <span className="shrink-0 text-muted">→</span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-2">
              {g.members.map((m) => (
                <span key={m.t.t} className="flex min-w-0 items-center gap-2">
                  <span className="text-3xl font-semibold leading-none">{m.t.t}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5">
                      <Dot state={m.state} />
                      <Reading token={m.t} mode={phonetics} stacked={false} className="text-xs" />
                      {m.variantOf && <span className="text-xs text-muted">= {m.variantOf}</span>}
                    </span>
                    {m.words.length > 0 && (
                      <span className="truncate text-sm text-muted">
                        {m.words
                          .slice(0, 2)
                          .map((w) => w.t.t)
                          .join(" ")}
                      </span>
                    )}
                  </span>
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      {rows.length > shown.length || all ? (
        <MoreButton open={all} total={rows.length} noun="groups" onClick={() => setAll(!all)} />
      ) : null}
    </>
  );
}
