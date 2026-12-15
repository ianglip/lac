// Helpers shared by the pack builders (review, hanzi, and every mode).
import type { Exercise, Pack, Token } from "../../shared/schemas";
import type { Env, UEnv } from "./env";

export const HAN = /[㐀-鿿]/;
export const isHan = (s: string): boolean => HAN.test(s);

export type ItemKind = "word" | "char" | "component" | "pattern" | "radical" | "zhuyin";

export type ItemRow = {
  id: number;
  kind: ItemKind;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  data: string | null; // JSON (shared/schemas ItemData)
};

/** Trim raw dictionary glosses for display: drop classifier refs and long parentheticals. */
export function cleanGloss(gloss: string): string {
  const cleaned = gloss
    .replace(/CL:[^,;/]+/g, "")
    .replace(/\([^)]{12,}\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;\s]+|[,;\s]+$/g, "")
    .trim();
  return cleaned.length > 0 ? cleaned : gloss;
}

/** A display token for an item row. */
export function tokenOf(row: Pick<ItemRow, "trad" | "pinyin" | "zhuyin" | "gloss">): Token {
  return {
    t: row.trad,
    p: row.pinyin ?? undefined,
    z: row.zhuyin ?? undefined,
    g: row.gloss ? cleanGloss(row.gloss) : undefined,
  };
}

export function parseData<T = Record<string, unknown>>(row: { data: string | null }): T {
  try {
    return (row.data ? JSON.parse(row.data) : {}) as T;
  } catch {
    return {} as T;
  }
}

/** Deterministic shuffle (same seed → same order), in place. Fisher–Yates over mulberry32. */
export function shuffle<T>(arr: T[], seed: number): T[] {
  // (The old version multiplied as a double, lost the low bits for large seeds and
  // left the answer first two times in three; found by the Origins session.)
  let a = Math.imul(seed | 0, 2654435761) >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** A fresh random seed for sessions that should differ each time. */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** Pick up to n entries from pool that pass `ok`, starting at a seeded offset. */
export function sample<T>(pool: T[], n: number, seed: number, ok: (x: T) => boolean = () => true): T[] {
  const out: T[] = [];
  if (pool.length === 0) return out;
  let idx = Math.abs(seed) % pool.length;
  for (let guard = 0; out.length < n && guard < pool.length; guard++, idx++) {
    const cand = pool[idx % pool.length]!;
    if (ok(cand) && !out.includes(cand)) out.push(cand);
  }
  return out;
}

/** Place the right answer among distractors; returns the options and the answer's index. */
export function withAnswer<T>(answer: T, distractors: T[], seed: number): { options: T[]; answer: number } {
  const options = shuffle([answer, ...distractors], seed);
  return { options, answer: options.indexOf(answer) };
}

/** A drill pack: built on demand by a mode, played once, never stored. */
export function drillPack(title: string, exercises: Exercise[]): Pack {
  return { version: 1, kind: "drill", title, exercises };
}

/** D1 caps bound parameters per statement; run an IN (...) query in chunks. */
export async function selectIn<T>(
  env: Env,
  sql: (holes: string) => string,
  values: Array<string | number>,
  chunk = 80,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < values.length; i += chunk) {
    const part = values.slice(i, i + chunk);
    const res = await env.DB.prepare(sql(part.map(() => "?").join(",")))
      .bind(...part)
      .all<T>();
    out.push(...res.results);
  }
  return out;
}

/** A setting of the signed-in user (settings with user_id 0 are app-wide). */
export async function getSetting<T>(env: UEnv, key: string): Promise<T | null> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE user_id = ? AND key = ?")
    .bind(env.uid, key)
    .first<{ value: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export async function setSetting(env: UEnv, key: string, value: unknown): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
  )
    .bind(env.uid, key, JSON.stringify(value))
    .run();
}
