// Shapes of /api/build responses (built in src/worker/modes/build.ts).
import type { ComponentRole, Token } from "../../../../shared/schemas";

/** 0 = not met, 1 = met, 2 = known (FSRS Review). */
export type State = 0 | 1 | 2;
export type Tally = { total: number; seen: number; known: number };
export type PackKind = "compose" | "words" | "sound" | "meaning" | "conv" | "bwords" | "multi";
export type Tab = "build" | "bridge";
export type FamilyRole = "phonetic" | "semantic";

export type FamilyRow = Tally & { key: string; p?: string; z?: string; g: string; members: string };
export type ConvRow = {
  simp: string;
  trad: string;
  simpLabel: string;
  tradLabel: string;
  uses: number;
  g: string;
  state: State;
  pairs: Array<[string, string]>;
};
export type MultiRow = {
  simp: string;
  state: State;
  drillable: boolean;
  members: Array<{ t: Token; state: State; variantOf?: string; words: Array<{ simp: string; t: Token }> }>;
};
export type Overview = {
  build: {
    compose: Tally & { next: string[] };
    words: Tally & { next: string[] };
    sound: FamilyRow[];
    meaning: FamilyRow[];
  };
  bridge: {
    conversions: Tally & { next: string[]; all: ConvRow[] };
    words: Tally & { next: string[] };
    multi: Tally & { next: string[]; groups: MultiRow[] };
  };
};
export type FamilyDetail = {
  role: FamilyRole;
  key: Token;
  members: Array<{
    t: Token;
    state: State;
    regular: boolean;
    parts: Array<{ c: string; role?: ComponentRole; g?: string }>;
  }>;
};

/** Start a drill: a section's next batch, or one family / conversion / group by key. */
export type Play = (kind: PackKind, key?: string) => void;
