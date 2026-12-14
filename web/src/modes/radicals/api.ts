// The Radicals mode's calls to /api/radicals, and the shapes they return.
import type { Forms, Pack, Token } from "../../../../shared/schemas";
import { api } from "../../api";

/** 0 not met · 1 met, still learning · 2 known (FSRS Review state). */
export type Learned = 0 | 1 | 2;

export type RadicalRow = {
  n: number; // Kangxi number
  c: string;
  variants: string[];
  meaning: string;
  p: string | null;
  z: string | null;
  strokes: number | null;
  count: number; // characters in the app filed under it
  state: Learned;
  due: boolean;
};

export type PathSet = { index: number; radicals: number[]; chars: number; cumulative: number };

export type PrimerExample = {
  char: Token;
  form: string; // the radical as it appears in this character
  radical: string;
  n: number;
  meaning: string;
  sound: string | null;
};

export type Overview = {
  radicals: RadicalRow[]; // path order
  sets: PathSet[];
  known: number;
  met: number;
  due: number;
  covered: number; // characters filed under the radicals known
  chars: number;
  primer: PrimerExample[];
};

export type RadicalChar = {
  id: number;
  t: string;
  p: string | null;
  z: string | null;
  g: string;
  band: number;
  as: string | null;
};

export type RadicalDetail = {
  n: number;
  id: number;
  c: string;
  variants: string[];
  meaning: string;
  area: string | null;
  p: string | null;
  z: string | null;
  strokes: number | null;
  term: string | null;
  hint: string | null;
  forms: Forms | null;
  position: string | null;
  rank: number;
  set: number;
  state: Learned;
  due: boolean;
  twins: Array<{ n: number; c: string; meaning: string }>;
  chars: RadicalChar[];
};

export const loadOverview = (): Promise<Overview> => api<Overview>("/api/radicals");
export const loadDetail = (n: number): Promise<RadicalDetail> => api<RadicalDetail>(`/api/radicals/${n}`);
/** query: "set=3", "set=3&cards=0", "n=85" or "practice=1". */
export const loadPack = (query: string): Promise<{ pack?: Pack; empty?: boolean }> =>
  api<{ pack?: Pack; empty?: boolean }>(`/api/radicals/pack?${query}`);

/** Tile colours by learned state, shared by the path and the browser. */
export const stateClass = (state: Learned): string =>
  state === 2 ? "border-green bg-greensoft" : state === 1 ? "border-gold/70 bg-panel" : "border-line bg-panel";
