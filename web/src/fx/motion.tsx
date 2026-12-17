// Small moving parts shared by the screens: sparks, a counting number, the
// session progress bar and the lantern sky. Styles are in fx.css.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Paper } from "./Lantern";

export const reducedMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const SPARK_COLORS = ["var(--gold)", "var(--green)", "var(--blue)", "#ffffff", "var(--flame)"];

/**
 * A ring of sparks thrown out from the centre of the nearest positioned parent.
 * Plays once on mount; change `key` to throw another.
 */
export function Burst({
  n = 12,
  spread = 64,
  delay = 0,
  colors = SPARK_COLORS,
}: {
  n?: number;
  /** How far the sparks fly, px. */
  spread?: number;
  delay?: number;
  colors?: string[];
}) {
  const sparks = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const angle = ((i + Math.random() * 0.7) / n) * Math.PI * 2;
        const dist = spread * (0.55 + Math.random() * 0.45);
        const size = 6 + Math.random() * 6;
        const kind = i % 3; // star, dot, streamer
        return {
          style: {
            "--dx": `${Math.cos(angle) * dist}px`,
            "--dy": `${Math.sin(angle) * dist}px`,
            "--fall": `${spread * 0.25}px`,
            "--rot": `${(Math.random() - 0.5) * 540}deg`,
            "--dur": `${650 + Math.random() * 350}ms`,
            "--delay": `${delay + Math.random() * 90}ms`,
            width: kind === 2 ? size * 0.5 : kind === 0 ? size * 1.5 : size,
            height: kind === 0 ? size * 1.5 : size,
            borderRadius: kind === 1 ? "50%" : kind === 2 ? 2 : 0,
            background: colors[i % colors.length],
          } as CSSProperties,
          star: kind === 0,
        };
      }),
    [n, spread, delay, colors],
  );
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
      {sparks.map((s, i) => (
        <span key={i} className={`fx-spark ${s.star ? "fx-spark-star" : ""}`} style={s.style} />
      ))}
    </span>
  );
}

/** A number that runs to its target. Starts at `from` (default: the target, so only later changes run). */
export function useCountUp(target: number, opts: { ms?: number; delay?: number; from?: number } = {}): number {
  const { ms = 800, delay = 0, from } = opts;
  const [shown, setShown] = useState(from ?? target);
  const at = useRef(shown);
  at.current = shown;
  useEffect(() => {
    const start = at.current;
    if (start === target) return;
    if (reducedMotion()) {
      setShown(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(start + (target - start) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, delay]);
  return shown;
}

/** A count on a dashboard: when it goes up it runs to the new value and pops gold. */
export function Tick({ value }: { value: number }) {
  const prev = useRef(value);
  const [bumps, setBumps] = useState(0);
  useEffect(() => {
    if (value > prev.current) setBumps((b) => b + 1);
    prev.current = value;
  }, [value]);
  const shown = useCountUp(value, { ms: 700 });
  return (
    <span key={bumps} className={`inline-block ${bumps > 0 ? "fx-count-pop" : ""}`}>
      {shown.toLocaleString()}
    </span>
  );
}

/** The session bar: springs to its new width, shines as it grows, burns gold on a run of right answers. */
export function ProgressBar({ value, hot = false }: { value: number; hot?: boolean }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-4 flex-1 overflow-hidden rounded-full bg-panel2"
    >
      <div
        className={`fx-bar relative h-full overflow-hidden rounded-full ${hot ? "bg-gold" : "bg-green"}`}
        style={{ width: pct === 0 ? 0 : `max(${pct}%, 1.75rem)` }}
      >
        <span className="absolute inset-x-2 top-[3px] h-[3px] rounded-full bg-white/30" />
        {pct > 0 && <span key={pct} className="fx-shine absolute inset-y-0 left-0 w-6 bg-white/40" />}
      </div>
    </div>
  );
}

/**
 * Paper lanterns drifting up behind a screen. The near ones are large, bright
 * and quick; the far ones small, dim and slow. `texts` are written on them,
 * nearest first.
 */
export function LanternSky({ texts, count = 14 }: { texts?: string[]; count?: number }) {
  const written = (texts ?? []).join("|");
  const lanterns = useMemo(() => {
    const words = written ? written.split("|") : [];
    if (reducedMotion()) return [];
    // Even columns, shuffled, so the sky never clumps.
    const cols = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
    return cols.map((col, i) => {
      const near = 1 - i / Math.max(1, count - 1); // 1 nearest … 0 farthest
      const size = 34 + near * 50;
      return {
        text: words[i],
        size,
        style: {
          left: `calc(${((col + 0.2 + Math.random() * 0.6) / count) * 100}% - ${size / 2}px)`,
          opacity: 0.3 + near * 0.7,
          animationDuration: `${19 - near * 9 + Math.random() * 3}s`,
          animationDelay: `${i === 0 ? 0.2 : Math.random() * 7}s`,
          zIndex: Math.round(near * 10),
        } as CSSProperties,
        sway: { animationDuration: `${2.6 + Math.random() * 2}s` } as CSSProperties,
      };
    });
  }, [written, count]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg width="0" height="0" className="absolute">
        <radialGradient id="paper-glow">
          <stop offset="0.4" stopColor="var(--paper)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--paper)" stopOpacity="0" />
        </radialGradient>
      </svg>
      {lanterns.map((l, i) => (
        <span key={i} className="fx-rise" style={l.style}>
          <span className="fx-sway block" style={l.sway}>
            <Paper size={l.size} text={l.text} />
          </span>
        </span>
      ))}
    </div>
  );
}
