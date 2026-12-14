// What /api/origins returns (src/worker/modes/origins.ts).
import type { AncientForm, ComponentRole, Forms, Pack } from "../../../../shared/schemas";
import { api } from "../../api";

export type StageKey = "pictograph" | "ideograph" | "phonosemantic";
export type EtymType = StageKey | "other";

export type PathChar = { id: number; c: string; g: string; done: boolean; skipped: boolean };
export type PathSet = { id: string; n: number; done: boolean; chars: PathChar[] };
export type PathStage = { key: StageKey; zh: string; title: string; blurb: string; sets: PathSet[] };
export type PathData = { stages: PathStage[]; total: number; learned: number; next: string | null };

/** A search hit. */
export type Brief = { c: string; p: string | null; z: string | null; g: string; forms: Forms; type: EtymType };

export type GlyphInfo = { form: AncientForm; n: number; era: string | null; note: string | null };

export type CharDetail = {
  char: string;
  id: number | null;
  kind: "char" | "component" | "radical" | null;
  p: string | null;
  z: string | null;
  meaning: string;
  simp: string | null;
  strokes: number | null;
  radical: { n: number; c: string; meaning: string } | null;
  type: EtymType | null;
  hint: string;
  forms: Forms;
  oldest: AncientForm | null;
  glyphs: GlyphInfo[];
  parts: Array<{
    c: string;
    role: ComponentRole;
    note: string | null;
    g: string;
    p: string | null;
    z: string | null;
    forms: Forms;
    open: boolean;
  }>;
  usedIn: string[];
  words: Array<{ id: number; t: string; p: string | null; z: string | null; g: string; tbcl: number | null }>;
  set: { id: string; stage: StageKey; n: number } | null;
};

export const TYPE_NAME: Record<EtymType, { zh: string; en: string }> = {
  pictograph: { zh: "象形", en: "picture" },
  ideograph: { zh: "會意", en: "combined pictures" },
  phonosemantic: { zh: "形聲", en: "meaning + sound" },
  other: { zh: "其他", en: "other origin" },
};

export const getPath = () => api<PathData>("/api/origins/path");
export const getSet = (id: string) => api<{ empty?: true; set?: string; pack?: Pack }>(`/api/origins/set/${id}`);
export const getDrill = () => api<{ empty?: true; pack?: Pack }>("/api/origins/drill");
export const markDone = (set: string) =>
  api<{ ok: true }>("/api/origins/done", { method: "POST", body: JSON.stringify({ set }) });
export const getChar = (c: string) => api<CharDetail>(`/api/origins/char/${encodeURIComponent(c)}`);
export const search = (q: string) =>
  api<{ results: Brief[]; starters?: true }>(`/api/origins/search?q=${encodeURIComponent(q)}`);
