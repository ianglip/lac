// The 107 points by level, each with its status.
import { useState } from "react";
import type { PointSummary } from "./types";
import { STAGE_LABEL, STATUS_BG, STATUS_LABEL, STATUS_TEXT } from "./types";

export type Filter = "all" | "gaps" | "solid";

export function StatusBar({ points, className = "" }: { points: PointSummary[]; className?: string }) {
  const n = (s: PointSummary["status"]) => points.filter((p) => p.status === s).length;
  const parts = [
    { key: "solid", n: n("solid") },
    { key: "shaky", n: n("shaky") },
    { key: "missing", n: n("missing") },
    { key: "unknown", n: n(null) },
  ] as const;
  return (
    <div className={`flex h-2.5 overflow-hidden rounded-full bg-panel2 ${className}`}>
      {parts.map((p) => p.n > 0 && <div key={p.key} className={STATUS_BG[p.key]} style={{ width: `${(100 * p.n) / points.length}%` }} />)}
    </div>
  );
}

export function Checklist({
  points,
  filter,
  onOpen,
}: {
  points: PointSummary[];
  filter: Filter;
  onOpen: (key: string) => void;
}) {
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const show = (p: PointSummary) => (filter === "all" ? true : filter === "solid" ? p.status === "solid" : p.status !== "solid");
  const stages = [0, 1, 2, 3].map((stage) => points.filter((p) => p.stage === stage)).filter((ps) => ps.length > 0);
  return (
    <div className="flex flex-col gap-5">
      {stages.map((all) => {
        const stage = all[0]!.stage;
        const rows = all.filter(show);
        const solid = all.filter((p) => p.status === "solid").length;
        const open = !closed.has(stage);
        return (
          <section key={stage}>
            <button
              onClick={() =>
                setClosed((prev) => {
                  const next = new Set(prev);
                  if (next.has(stage)) next.delete(stage);
                  else next.add(stage);
                  return next;
                })
              }
              className="mb-2 flex w-full items-center gap-3 text-left"
              aria-expanded={open}
            >
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{STAGE_LABEL[stage]}</h2>
              <StatusBar points={all} className="flex-1" />
              <span className="text-sm font-bold tabular-nums">
                {solid}
                <span className="text-muted">/{all.length}</span>
              </span>
              <span className="w-3 text-xs text-muted">{open ? "▾" : "▸"}</span>
            </button>
            {open && (
              <ul className="flex flex-col gap-1.5">
                {rows.map((p) => (
                  <li key={p.key}>
                    <button
                      onClick={() => onOpen(p.key)}
                      className="flex w-full items-center gap-3 rounded-xl border-2 border-line bg-panel px-3 py-2.5 text-left hover:border-muted"
                    >
                      <span className={`h-3 w-3 shrink-0 rounded-full ${STATUS_BG[p.status ?? "unknown"]}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold leading-snug">{p.title ?? p.zh}</span>
                        <span className="block truncate text-xs text-muted">{p.structure ?? `TBCL ${p.n}`}</span>
                      </span>
                      <span className={`shrink-0 text-right text-xs font-bold ${STATUS_TEXT[p.status ?? "unknown"]}`}>
                        {p.status ? STATUS_LABEL[p.status] : "—"}
                        {p.status && !p.tested && <span className="block font-normal text-muted">assumed</span>}
                        {p.due && <span className="block font-normal text-blue">due</span>}
                      </span>
                    </button>
                  </li>
                ))}
                {rows.length === 0 && <li className="px-1 text-sm text-muted">{filter === "gaps" ? "No gaps here." : "Nothing here yet."}</li>}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
