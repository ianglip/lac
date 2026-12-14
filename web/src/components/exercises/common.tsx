// Bits every exercise renderer shares.
import type { ReactNode } from "react";
import type { Sentence, Token } from "../../../../shared/schemas";

export const sentenceText = (s: Sentence): string => s.tokens.map((t) => t.t).join("");

export function Instruction({ children }: { children: ReactNode }) {
  return <h2 className="mb-5 text-lg font-bold text-muted">{children}</h2>;
}

export function TileFace({ token }: { token: Token }) {
  return <>{token.t}</>;
}

/** Deterministic shuffle keyed by a string (same exercise → same order). */
export function shuffleSeeded<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = (Math.imul(h ^ c.charCodeAt(0), 16777619)) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** Class for a selectable option button (the blue "picked" state included). */
export const optionClass = (picked: boolean, extra = ""): string =>
  `btn3d rounded-xl border-2 border-b-4 ${picked ? "border-blue bg-bluesoft" : "border-line bg-panel"} ${extra}`;
