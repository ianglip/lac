// Small pieces shared by the Build and Bridge tabs.
import type { ReactNode } from "react";
import type { State, Tally } from "./types";

/** Known (green) over met (gold) over the whole. */
export function Bar({ t }: { t: Tally }) {
  const pct = (n: number) => (t.total === 0 || n === 0 ? "0%" : `${Math.max(2, Math.round((100 * n) / t.total))}%`);
  return (
    <div
      className="relative h-2 w-full overflow-hidden rounded-full bg-panel2"
      role="img"
      aria-label={`${t.known} known, ${t.seen} met, of ${t.total}`}
    >
      <div className="absolute inset-y-0 left-0 rounded-full bg-gold/60" style={{ width: pct(t.seen) }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-green" style={{ width: pct(t.known) }} />
    </div>
  );
}

export function Count({ t }: { t: Tally }) {
  return (
    <span className="whitespace-nowrap text-sm font-bold tabular-nums">
      <span className="text-green">{t.known}</span>
      <span className="text-muted">/{t.total.toLocaleString()}</span>
    </span>
  );
}

export function Dot({ state }: { state: State }) {
  const tone = state === 2 ? "bg-green" : state === 1 ? "bg-gold" : "bg-line";
  return (
    <span
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${tone}`}
      title={state === 2 ? "Known" : state === 1 ? "Met" : "New"}
    />
  );
}

/** One numbered step of a tab: title, count and bar, then its content. */
export function Step({
  n,
  title,
  tally,
  children,
}: {
  n: number;
  title: string;
  tally?: Tally;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border-2 border-line bg-panel p-4">
      <div className="mb-2 flex items-center gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-panel2 text-sm font-extrabold text-muted">
          {n}
        </span>
        <h2 className="flex-1 text-lg font-extrabold leading-tight">{title}</h2>
        {tally && <Count t={tally} />}
      </div>
      {tally && (
        <div className="mb-3">
          <Bar t={tally} />
        </div>
      )}
      {children}
    </section>
  );
}

/** The green action of a step. `hint` is the desktop key that triggers it. */
export function Go({
  label,
  hint,
  busy,
  disabled,
  onClick,
}: {
  label: string;
  hint?: string;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || busy}
      className="btn3d w-full rounded-2xl border-greenedge bg-green px-4 py-3 text-base font-extrabold uppercase tracking-wide text-bg sm:w-auto sm:min-w-44"
    >
      {busy ? "…" : label}
      {hint && <kbd className="ml-2 hidden rounded bg-black/15 px-1.5 text-xs font-bold sm:inline">{hint}</kbd>}
    </button>
  );
}

/** "Next: 個 就 這 …" — what the step's button will drill. */
export function NextLine({ items, sep = " " }: { items: string[]; sep?: string }) {
  if (items.length === 0) return null;
  return (
    <p className="mb-3 truncate text-xl">
      <span className="mr-2 align-middle text-xs font-bold uppercase tracking-wide text-muted">Next</span>
      {items.join(sep)}
    </p>
  );
}

export function MoreButton({ open, total, noun, onClick }: { open: boolean; total: number; noun: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="mt-3 w-full rounded-xl border-2 border-line px-3 py-2 text-sm font-bold text-muted hover:text-ink">
      {open ? "Show fewer" : `Show all ${total} ${noun}`}
    </button>
  );
}
