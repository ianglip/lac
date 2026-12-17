// The end of a session: the lantern is let go, the sky fills with lanterns
// carrying the words just practised, and the numbers land one after another.
import type { ReactNode } from "react";
import { MILESTONES } from "../../../shared/milestones";
import { Flame, Lantern } from "../fx/Lantern";
import { Burst, LanternSky, useCountUp } from "../fx/motion";

export type SessionSummary = {
  total: number;
  correct: number;
  ms: number;
  /** XP the server credited for this session's answers. */
  xp: number;
  /** Milestone keys reached during the session. */
  milestones: string[];
  /** The day streak, when this session extended it. */
  streak: number | null;
  /** Words practised, to write on the lanterns. */
  words: string[];
};

const clock = (ms: number): string => {
  const s = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function Complete({ summary, onExit }: { summary: SessionSummary; onExit: () => void }) {
  const { total, correct, ms, xp, milestones, streak, words } = summary;
  const graded = total > 0;
  const pct = graded ? Math.round((100 * correct) / total) : 100;
  const perfect = graded && correct === total;
  const reached = milestones.map((key) => MILESTONES.find((m) => m.key === key)).filter((m) => m !== undefined);
  const shownXp = useCountUp(xp, { ms: 900, delay: 900, from: 0 });
  const shownPct = useCountUp(pct, { ms: 900, delay: 1020, from: 0 });

  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
      <LanternSky texts={words} count={perfect ? 18 : 12} />
      <div className="relative z-20 flex w-full max-w-md flex-col items-center">
        <div className="fx-ascend relative">
          <Burst n={perfect ? 22 : 14} spread={perfect ? 130 : 100} delay={950} />
          <Lantern mood={pct >= 60 ? "cheer" : "idle"} size={168} />
        </div>
        <h1 className="fx-land mt-3 text-3xl font-extrabold text-gold" style={{ animationDelay: "650ms" }}>
          {perfect ? "Perfect session!" : "Session complete!"}
        </h1>
        <p className="fx-land mt-1 text-muted" style={{ animationDelay: "760ms" }}>
          {!graded
            ? "All read."
            : perfect
              ? "Not one miss."
              : `${correct} of ${total} right. The misses come back in review.`}
        </p>

        <div className="mt-7 grid w-full grid-cols-3 gap-3">
          <StatCard tone="gold" label="XP" delay={880}>
            <BoltIcon />
            {shownXp}
          </StatCard>
          <StatCard tone="green" label="Accuracy" delay={1000}>
            <Ring pct={graded ? shownPct : 100} />
            {graded ? `${shownPct}%` : "—"}
          </StatCard>
          <StatCard tone="blue" label="Time" delay={1120}>
            <ClockIcon />
            {clock(ms)}
          </StatCard>
        </div>

        {streak !== null && (
          <div
            className="fx-land mt-4 flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-line bg-panel px-4 py-3"
            style={{ animationDelay: "1350ms" }}
          >
            <span className="fx-ignite" style={{ animationDelay: "1550ms" }}>
              <Flame size={34} />
            </span>
            <span className="text-left">
              <span className="block text-xl font-extrabold leading-tight" style={{ color: "var(--flame)" }}>
                {streak} day streak
              </span>
              <span className="block text-sm text-muted">{streak === 1 ? "Lit today." : "Kept alight today."}</span>
            </span>
          </div>
        )}

        {reached.map((m, i) => (
          <div
            key={m.key}
            className="fx-land relative mt-4 w-full rounded-2xl border-2 border-gold bg-panel px-4 py-3 font-extrabold text-gold"
            style={{ animationDelay: `${1500 + i * 140}ms` }}
          >
            <Burst n={10} spread={90} delay={1700 + i * 140} />
            Split reached: {m.label}
          </div>
        ))}

        <button
          onClick={onExit}
          className="btn3d fx-land mt-8 w-full rounded-2xl border-greenedge bg-green px-10 py-3.5 text-lg font-extrabold uppercase tracking-wide text-bg"
          style={{ animationDelay: "1300ms" }}
        >
          Done
        </button>
      </div>
    </div>
  );
}

const TONE = {
  gold: { box: "border-gold bg-gold", text: "text-gold" },
  green: { box: "border-green bg-green", text: "text-green" },
  blue: { box: "border-blue bg-blue", text: "text-blue" },
} as const;

/** A chunky result card: the label on a coloured cap, the figure on the dark face under it. */
function StatCard({
  tone,
  label,
  delay,
  children,
}: {
  tone: keyof typeof TONE;
  label: string;
  delay: number;
  children: ReactNode;
}) {
  return (
    <div className={`fx-land rounded-2xl border-2 ${TONE[tone].box}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="py-1 text-xs font-extrabold uppercase tracking-wide text-bg">{label}</div>
      <div
        className={`flex items-center justify-center gap-1.5 rounded-[13px] bg-bg px-1 py-4 text-xl font-extrabold tabular-nums ${TONE[tone].text}`}
      >
        {children}
      </div>
    </div>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 8;
  const len = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden className="-rotate-90">
      <circle cx="11" cy="11" r={r} fill="none" stroke="var(--green-soft)" strokeWidth="4" />
      <circle
        cx="11"
        cy="11"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - pct / 100)}
      />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg viewBox="0 0 20 24" width="17" height="20" aria-hidden>
      <path d="M12.5 1 2 13.5h6L6.5 23 18 9.5h-6.5L12.5 1Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 22 22" width="20" height="20" aria-hidden>
      <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M11 6v5.5l3.5 2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
