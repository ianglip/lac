// The lantern: a sky lantern (天燈) with a face. It floats on its own, jumps
// when an answer is right and wobbles when one is wrong. `Flame` is the same
// flame it carries, used for streaks and combos. `Paper` is the plain paper
// lantern the sky is filled with; it can carry a character.
// Remount (change `key`) to play a mood's entrance again.

import { useId } from "react";

export type Mood = "idle" | "cheer" | "oops";

const BODY = "M60 12C88 12 102 28 102 50c0 20-10 38-16 50H34C28 88 18 70 18 50 18 28 32 12 60 12Z";

export function Lantern({
  mood = "idle",
  size = 96,
  float = true,
  className = "",
}: {
  mood?: Mood;
  /** Height in px. */
  size?: number;
  float?: boolean;
  className?: string;
}) {
  const clip = useId();
  return (
    <svg
      viewBox="0 0 120 140"
      width={(size * 120) / 140}
      height={size}
      aria-hidden
      className={`lt lt-${mood} ${float ? "lt-float" : ""} ${className}`}
    >
      <radialGradient id={`${clip}g`}>
        <stop offset="0.45" stopColor="var(--paper)" stopOpacity="0.3" />
        <stop offset="1" stopColor="var(--paper)" stopOpacity="0" />
      </radialGradient>
      <circle className="lt-glow" cx="60" cy="58" r="66" fill={`url(#${clip}g)`} />
      <g className="lt-body">
        <ellipse className="lt-arm-l" cx="20" cy="70" rx="6.5" ry="10.5" fill="var(--paper-shade)" />
        <ellipse className="lt-arm-r" cx="100" cy="70" rx="6.5" ry="10.5" fill="var(--paper-shade)" />

        {/* the burner hanging under the mouth */}
        <path d="M40 106 54 126M80 106 66 126" stroke="var(--bamboo)" strokeWidth="1.6" strokeLinecap="round" />
        <g transform="translate(51.5 105) scale(0.7)">
          <FlameShape className="lt-flame" />
        </g>
        <rect x="52" y="124" width="16" height="6" rx="3" fill="var(--bamboo)" />

        {/* paper */}
        <path d={BODY} fill="var(--paper)" />
        <clipPath id={clip}>
          <path d={BODY} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          <path d="M84 8c28 22 24 72 2 96H70c20-24 26-64 2-94Z" fill="var(--paper-shade)" />
          <ellipse cx="38" cy="33" rx="6.5" ry="12" transform="rotate(30 38 33)" fill="var(--paper-light)" />
        </g>
        <rect x="31" y="96" width="58" height="11" rx="5.5" fill="var(--bamboo)" />
        <rect x="37" y="98.5" width="46" height="2.5" rx="1.25" fill="#a96c20" />

        <Face mood={mood} />
      </g>
    </svg>
  );
}

function Face({ mood }: { mood: Mood }) {
  const ink = "var(--ink-brown)";
  const cheeks = (
    <>
      <ellipse cx="35" cy="67" rx="6.5" ry="4.2" fill="#f0763c" opacity="0.5" />
      <ellipse cx="85" cy="67" rx="6.5" ry="4.2" fill="#f0763c" opacity="0.5" />
    </>
  );
  if (mood === "cheer") {
    return (
      <g>
        {cheeks}
        <path d="M39 57q7-10 14 0M67 57q7-10 14 0" fill="none" stroke={ink} strokeWidth="3.6" strokeLinecap="round" />
        <path d="M50 66h20c0 9-4.5 14-10 14s-10-5-10-14Z" fill={ink} />
        <path d="M54.5 76c3-2.6 8-2.6 11 0-1.6 2.6-3.4 4-5.5 4s-3.9-1.4-5.5-4Z" fill="#f0763c" />
      </g>
    );
  }
  if (mood === "oops") {
    return (
      <g>
        {cheeks}
        <path d="M38 50.5l12-5M82 50.5l-12-5" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        <g className="lt-eyes">
          <circle cx="46" cy="58" r="5" fill={ink} />
          <circle cx="74" cy="58" r="5" fill={ink} />
          <circle cx="44.5" cy="56.2" r="1.7" fill="#fff" />
          <circle cx="72.5" cy="56.2" r="1.7" fill="#fff" />
        </g>
        <path d="M54 74q3-3.5 6 0t6 0" fill="none" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
        <path className="lt-drop" d="M93 26c3 4.5 4.5 7 4.5 9.2a4.5 4.5 0 0 1-9 0c0-2.2 1.5-4.7 4.5-9.2Z" fill="var(--blue)" />
      </g>
    );
  }
  return (
    <g>
      {cheeks}
      <g className="lt-eyes">
        <ellipse cx="46" cy="55" rx="5.4" ry="7" fill={ink} />
        <ellipse cx="74" cy="55" rx="5.4" ry="7" fill={ink} />
        <circle cx="44.3" cy="52.2" r="2.1" fill="#fff" />
        <circle cx="72.3" cy="52.2" r="2.1" fill="#fff" />
      </g>
      <path d="M53 68q7 7 14 0" fill="none" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
    </g>
  );
}

/** The flame's two shapes, in a 24×30 box. */
function FlameShape({ className = "" }: { className?: string }) {
  return (
    <g className={className}>
      <path
        d="M12 1c2 6 9 9 9 17 0 6.5-4 11-9 11s-9-4.5-9-11c0-5 3-7 4.5-10.5C9 10 10 10.5 10.5 11c0-4 .5-7 1.5-10Z"
        fill="var(--flame)"
      />
      <path d="M12 14c2 3 4.5 4.5 4.5 8 0 3.5-2 5.5-4.5 5.5S7.5 25.5 7.5 22c0-3 2.5-4.5 4.5-8Z" fill="var(--flame-core)" />
    </g>
  );
}

/** The streak flame. `lit={false}` draws it burnt out. */
export function Flame({ size = 20, lit = true, className = "" }: { size?: number; lit?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 30"
      width={(size * 24) / 30}
      height={size}
      aria-hidden
      className={`inline-block overflow-visible ${lit ? "" : "opacity-40 grayscale"} ${className}`}
    >
      <FlameShape className={lit ? "fx-flame" : ""} />
    </svg>
  );
}

/** A plain paper lantern for the sky. One or two characters are written down its side. */
export function Paper({ size = 48, text }: { size?: number; text?: string }) {
  const chars = text ? [...text].slice(0, 2) : [];
  return (
    <svg viewBox="0 0 60 78" width={(size * 60) / 78} height={size} aria-hidden className="overflow-visible">
      <circle cx="30" cy="28" r="36" fill="url(#paper-glow)" />
      <path d="M30 4c14 0 21 8 21 19 0 10-5 19-8 25H17c-3-6-8-15-8-25C9 12 16 4 30 4Z" fill="var(--paper)" />
      <path d="M41 6.5c11 9 10 29 2 41.5h-7c8-12 10-30 1-43Z" fill="var(--paper-shade)" />
      <rect x="15.5" y="46" width="29" height="5.5" rx="2.750" fill="var(--bamboo)" />
      <ellipse cx="30" cy="60" rx="3.2" ry="5.5" fill="var(--flame)" />
      <ellipse cx="30" cy="61.5" rx="1.6" ry="3" fill="var(--flame-core)" />
      {chars.length === 1 && (
        <text x="28" y="34" textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--ink-brown)">
          {chars[0]}
        </text>
      )}
      {chars.length === 2 &&
        chars.map((c, i) => (
          <text key={i} x="28" y={24 + i * 16} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--ink-brown)">
            {c}
          </text>
        ))}
    </svg>
  );
}
