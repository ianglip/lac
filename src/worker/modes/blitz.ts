// /api/blitz — the vocabulary speedrun. Mounted from src/worker/index.ts.
//   GET  /deck    everything a round needs: due words, then new words from the
//                 frontier, each with its cards and options already built
//   POST /finish  the whole run, once: FSRS grades from answer speed, the run row,
//                 personal bests and splits
// The round itself runs in the browser (shared/blitz.ts has the rules).
import { Hono } from "hono";
import {
  type BlitzAnswer,
  type BlitzCard,
  type BlitzDeck,
  type BlitzWord,
  type Bests,
  type CardType,
  etaDays,
  type FinishBody,
  type FinishResult,
  gradeFor,
  isCardType,
  isRoundSeconds,
  scoreRun,
  type Splits,
} from "../../../shared/blitz";
import { MILESTONES } from "../../../shared/milestones";
import { type AttemptInput, recordAttempts } from "../attempts";
import { type AppEnv, ue, type UEnv } from "../env";
import { cleanGloss, isHan, randomSeed, selectIn, shuffle } from "../lib";
import { knownCounts, taipeiDay } from "../progress";

export const blitz = new Hono<AppEnv>();

// ---------- deck building (pure: rows in, deck out) ----------

/** A word as the deck builder sees it. */
export type WordRow = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  plain?: string | null; // toneless pinyin
  gloss: string | null;
  tbcl?: number | null;
  band?: number | null; // TOCFL band
  rank?: number | null;
  simp?: string | null;
  senses?: string | null; // JSON array, parsed on first use
};

export type CharRow = { trad: string; gloss: string | null; data: string | null };

const NO_LEVEL = 99;
const NO_RANK = 999_999;
export const levelOf = (w: Pick<WordRow, "tbcl" | "band">): number => w.tbcl ?? w.band ?? NO_LEVEL;

/** The frontier: lowest TBCL level first (TOCFL band when a word has none), then the commonest. */
export function frontierOrder<T extends Pick<WordRow, "id" | "tbcl" | "band" | "rank">>(words: readonly T[]): T[] {
  return [...words].sort(
    (a, b) => levelOf(a) - levelOf(b) || (a.rank ?? NO_RANK) - (b.rank ?? NO_RANK) || a.id - b.id,
  );
}

const CJK = /[⺀-鿿豈-﫿]/;
const JUNK = /\[|\bvariant of\b|^surname\b|^CL:|^see\b|^abbr\. for|^also (written|pr\.)|^used in\b/i;
const balanced = (s: string): boolean => (s.match(/\(/g)?.length ?? 0) === (s.match(/\)/g)?.length ?? 0);

/** A sense fit to show: plain English, no cross-references, not a fragment of a split parenthetical. */
function usable(sense: string): boolean {
  return sense.length > 0 && sense.length <= 60 && !CJK.test(sense) && !JUNK.test(sense) && balanced(sense);
}

type Word = WordRow & {
  shown: string[]; // usable senses, in dictionary order
  g: string; // short meaning
  keys: Set<string>; // every sense, normalized — two words that share one can answer the same question
  chars: string[];
  sound: string; // reading with case and spaces dropped
};

function sensesOf(row: WordRow): string[] {
  let extra: unknown = [];
  try {
    extra = row.senses ? JSON.parse(row.senses) : [];
  } catch {
    extra = [];
  }
  const list = Array.isArray(extra) ? extra.filter((s): s is string => typeof s === "string") : [];
  return [row.gloss ?? "", ...list];
}

/** Normalized sense keys: "to speak; to say (sth)" → speak, say. */
export function senseKeys(senses: readonly string[]): Set<string> {
  const keys = new Set<string>();
  for (const raw of senses) {
    for (const part of raw.replace(/\([^)]*\)/g, " ").split(/[;,/]/)) {
      const k = part
        .toLowerCase()
        .replace(/[^a-z0-9' -]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(to|a|an|the) /, "");
      if (k) keys.add(k);
    }
  }
  return keys;
}

const MEANING_CHARS = 40;

const parenthetical = (s: string): boolean => /^\([^()]*\)$/.test(s);

/** Short meaning for an option: the first usable sense, plus more while they fit. */
export function shortMeaning(shown: readonly string[]): string {
  const out: string[] = [];
  let len = 0;
  for (const s of shown) {
    if (out.length === 3) break;
    if (out.length > 0 && (parenthetical(s) || len + s.length + 3 > MEANING_CHARS)) continue;
    out.push(s);
    len += s.length + 3;
  }
  return out.join(" · ");
}

/** Null when the word has no meaning fit to show (cross-reference-only entries). */
function prepare(row: WordRow): Word | null {
  const all = sensesOf(row);
  const shown: string[] = [];
  for (const s of all) {
    // Some glosses pack several senses into one string: "(bound form) up; upper; above".
    for (const piece of s.split(";")) {
      const c = cleanGloss(piece.replace(/^\s*\(bound form\)\s*/i, "")).trim();
      if (usable(c) && !shown.includes(c)) shown.push(c);
    }
  }
  if (shown.length === 0 || !row.trad) return null;
  return {
    ...row,
    shown,
    g: shortMeaning(shown),
    keys: senseKeys(all),
    chars: [...row.trad].filter(isHan),
    sound: (row.pinyin ?? row.zhuyin ?? "").toLowerCase().replace(/\s+/g, ""),
  };
}

const overlaps = (a: Set<string>, b: Set<string>): boolean => {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const k of small) if (big.has(k)) return true;
  return false;
};

const isVerb = (w: Word): boolean => w.shown[0]?.startsWith("to ") ?? false;

/** Could `c` also be a right answer to this card about `w`? */
function alsoRight(type: CardType, w: Word, c: Word): boolean {
  if (c.id === w.id || c.trad === w.trad) return true;
  switch (type) {
    case "w2m":
      return c.g === w.g || overlaps(w.keys, c.keys);
    case "m2w":
      return overlaps(w.keys, c.keys);
    case "r2w":
      return c.sound === w.sound || (!!w.zhuyin && c.zhuyin === w.zhuyin);
    case "s2t":
      return (c.simp ?? c.trad) === w.simp;
  }
}

/** How plausible `c` is as a wrong option: same level, similar length, same area. Higher is better. */
function plausibility(type: CardType, w: Word, c: Word, jitter: number): number {
  const gap = Math.abs(levelOf(w) - levelOf(c));
  let s = (gap === 0 ? 3 : gap === 1 ? 1.5 : 0) + jitter;
  const sameLength = c.chars.length === w.chars.length;
  const shared = c.chars.some((ch) => w.chars.includes(ch));
  if (type === "w2m") {
    // Options are meanings: match the look of the right one.
    if (isVerb(c) === isVerb(w)) s += 2;
    if (Math.abs(c.g.length - w.g.length) <= 8) s += 2;
    if (sameLength) s += 1;
  } else {
    if (sameLength) s += 3;
    if (shared) s += type === "s2t" ? 4 : 2;
    if (type === "m2w" && isVerb(c) === isVerb(w)) s += 1.5;
    if (type === "r2w" && !!w.plain && c.plain === w.plain) s += 3; // same syllables, another tone
    if (type === "s2t" && c.simp) s += 2; // every option should look "traditional"
  }
  return s;
}

/** Candidate pool indexed so each word looks at a few dozen neighbours, not the whole lexicon. */
export type Pool = {
  byLength: Map<number, Word[]>;
  byChar: Map<string, Word[]>;
  all: Word[];
};

export function makePool(rows: readonly WordRow[], seed: number): Pool {
  const seen = new Set<number>();
  const all: Word[] = [];
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const w = prepare(r);
    if (w) all.push(w);
  }
  shuffle(all, seed);
  const byLength = new Map<number, Word[]>();
  const byChar = new Map<string, Word[]>();
  for (const w of all) {
    const bucket = byLength.get(w.chars.length) ?? [];
    bucket.push(w);
    byLength.set(w.chars.length, bucket);
    for (const ch of new Set(w.chars)) {
      const list = byChar.get(ch) ?? [];
      list.push(w);
      byChar.set(ch, list);
    }
  }
  return { byLength, byChar, all };
}

const SCAN = 48; // same-length neighbours looked at per card
const SHARED = 16; // plus words that share a character

function candidates(w: Word, pool: Pool, seed: number): Word[] {
  const out = new Map<number, Word>();
  const take = (list: Word[] | undefined, n: number, offset: number) => {
    if (!list || list.length === 0) return;
    const start = Math.abs(offset) % list.length;
    for (let i = 0; i < Math.min(n, list.length); i++) {
      const c = list[(start + i) % list.length]!;
      if (c.id !== w.id) out.set(c.id, c);
    }
  };
  for (const ch of w.chars) take(pool.byChar.get(ch), SHARED, seed + w.id);
  // Nearest in level first, so "same level" has enough to choose from.
  const same = (pool.byLength.get(w.chars.length) ?? []).filter((c) => Math.abs(levelOf(c) - levelOf(w)) <= 1);
  take(same, SCAN, seed * 7 + w.id);
  if (out.size < 12) take(pool.byLength.get(w.chars.length), SCAN, seed + w.id * 3);
  if (out.size < 12) take(pool.all, SCAN, seed + w.id * 5);
  return [...out.values()];
}

/** 0–1.5, steady for a (candidate, word, seed): which near-equal neighbours a card gets varies by word and run. */
function jitter(a: number, b: number, seed: number): number {
  let h = (Math.imul(a, 2654435761) ^ Math.imul(b, 40503) ^ seed) >>> 0;
  h = (Math.imul(h ^ (h >>> 15), 2246822519) ^ (h >>> 13)) >>> 0;
  return ((h % 1000) / 1000) * 1.5;
}

const optionText = (type: CardType, w: Word): string => (type === "w2m" ? w.g : w.trad);

/** One card, or null when three clean wrong options cannot be found. */
export function buildCard(type: CardType, w: Word, pool: Pool, seed: number): BlitzCard | null {
  if (type === "s2t" && !w.simp) return null;
  if (type === "r2w" && !w.sound) return null;
  const ranked = candidates(w, pool, seed)
    .filter((c) => !alsoRight(type, w, c))
    .map((c) => ({ c, s: plausibility(type, w, c, jitter(c.id, w.id, seed)) }))
    .sort((a, b) => b.s - a.s || a.c.id - b.c.id);
  const right = optionText(type, w);
  const wrong: string[] = [];
  const picked: Word[] = [];
  for (const { c } of ranked) {
    const text = optionText(type, c);
    if (text === right || wrong.includes(text)) continue;
    // Wrong options that could stand in for each other make a card feel like a trick.
    if (type !== "r2w" && type !== "s2t" && picked.some((p) => overlaps(p.keys, c.keys))) continue;
    wrong.push(text);
    picked.push(c);
    if (wrong.length === 3) break;
  }
  if (wrong.length < 3) return null;
  const options = shuffle([right, ...wrong], seed + w.id * 13 + type.charCodeAt(0));
  return { type, options, answer: options.indexOf(right) };
}

/** As many whole sentences as fit in `max` characters. */
function firstSentences(text: string, max: number): string {
  let out = "";
  for (const sentence of text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? []) {
    if (out.length + sentence.length > max) break;
    out += sentence;
  }
  return out.trim();
}

const ROLE: Record<string, string> = { semantic: "meaning", phonetic: "sound", iconic: "picture", form: "shape" };

/** What the teach card can say about how a new word is put together. */
export function hintFor(w: Pick<Word, "chars">, chars: ReadonlyMap<string, CharRow>): BlitzWord["hint"] {
  if (w.chars.length === 1) {
    const row = chars.get(w.chars[0]!);
    if (!row) return undefined;
    let data: {
      etym?: { hint?: string; forms?: { oracle?: number } };
      parts?: Array<{ c: string; role: string }>;
    } = {};
    try {
      data = row.data ? JSON.parse(row.data) : {};
    } catch {
      data = {};
    }
    const parts = (data.parts ?? []).map((p) => `${p.c} ${ROLE[p.role] ?? p.role}`).join(" + ");
    const origin = firstSentences(data.etym?.hint ?? "", 150) || parts || undefined;
    const oracle = (data.etym?.forms?.oracle ?? 0) > 0;
    return origin || oracle ? { origin, oracle: oracle || undefined } : undefined;
  }
  const parts: Array<{ c: string; g: string }> = [];
  for (const c of w.chars) {
    const row = chars.get(c);
    const g = row?.gloss ? cleanGloss(row.gloss) : "";
    const first = g.split(/[;,]/)[0]?.trim() ?? "";
    if (first && first.length <= 28 && !CJK.test(first) && !JUNK.test(first)) parts.push({ c, g: first });
  }
  return parts.length === w.chars.length && parts.length > 1 ? { parts } : undefined;
}

const TYPES: readonly CardType[] = ["w2m", "m2w", "r2w", "s2t"];

export type DeckInput = {
  due: readonly WordRow[]; // most overdue first
  fresh: readonly WordRow[]; // words never met, any order
  pool: readonly WordRow[]; // wrong options come from here (deck words are added)
  chars?: ReadonlyMap<string, CharRow>;
  seed: number;
  maxDue?: number;
  maxNew?: number;
};

/** Due words first, then new words in frontier order, each with its cards built. */
export function buildWords(input: DeckInput): BlitzWord[] {
  const { seed, maxDue = 100, maxNew = 50 } = input;
  const fresh = frontierOrder(input.fresh);
  const pool = makePool([...input.due, ...fresh.slice(0, maxNew * 2), ...input.pool], seed);
  const prepared = new Map(pool.all.map((w) => [w.id, w]));
  const chars = input.chars ?? new Map<string, CharRow>();
  const out: BlitzWord[] = [];
  const taken = new Set<number>();

  const add = (row: WordRow, isNew: boolean): boolean => {
    const w = prepared.get(row.id);
    if (!w || taken.has(w.id)) return false;
    const cards = TYPES.map((t) => buildCard(t, w, pool, seed)).filter((c): c is BlitzCard => c !== null);
    if (cards.length === 0) return false;
    taken.add(w.id);
    const more = w.shown.filter((s) => !w.g.includes(s)).slice(0, 4).join("; ");
    out.push({
      id: w.id,
      t: w.trad,
      p: w.pinyin ?? undefined,
      z: w.zhuyin ?? undefined,
      g: w.g,
      more: more || undefined,
      simp: w.simp ?? undefined,
      isNew,
      hint: isNew ? hintFor(w, chars) : undefined,
      cards,
    });
    return true;
  };

  let n = 0;
  for (const row of input.due) {
    if (n >= maxDue) break;
    if (add(row, false)) n++;
  }
  n = 0;
  for (const row of fresh) {
    if (n >= maxNew) break;
    if (add(row, true)) n++;
  }
  return out;
}

// ---------- queries ----------

const WORD_COLS = `i.id, i.trad, i.pinyin, i.zhuyin, i.plain, i.gloss,
  json_extract(i.data, '$.tbcl') tbcl, json_extract(i.data, '$.tocflBand') band,
  json_extract(i.data, '$.rank') rank, json_extract(i.data, '$.simp') simp,
  json_extract(i.data, '$.senses') senses`;
const LEVEL_SQL = `COALESCE(json_extract(i.data, '$.tbcl'), json_extract(i.data, '$.tocflBand'), ${NO_LEVEL})`;
const RANK_SQL = `COALESCE(json_extract(i.data, '$.rank'), ${NO_RANK})`;

const MAX_DUE = 100;
const MAX_NEW = 50;
const POOL_SIZE = 900;

async function bestsOf(env: UEnv): Promise<Bests> {
  const rows = await env.DB.prepare(
    `SELECT CAST(json_extract(detail, '$.seconds') AS INTEGER) s, max(score) score, max(correct) correct,
            max(max_combo) maxCombo, count(*) runs
     FROM runs WHERE user_id = ? AND mode = 'blitz' GROUP BY s`,
  )
    .bind(env.uid)
    .all<{ s: number | null; score: number; correct: number; maxCombo: number; runs: number }>();
  const out: Bests = {};
  for (const r of rows.results) {
    if (isRoundSeconds(r.s)) out[r.s] = { score: r.score, correct: r.correct, maxCombo: r.maxCombo, runs: r.runs };
  }
  return out;
}

const DAY = 86_400;

/** Words known against the word milestones, with the pace of the last week. */
export async function splitsBoard(env: UEnv, now: Date = new Date()): Promise<Splits> {
  const nowS = Math.floor(now.getTime() / 1000);
  const weekAgo = taipeiDay(new Date(now.getTime() - 6 * DAY * 1000));
  const [known, reachedRows, gained, first, days] = await Promise.all([
    knownCounts(env),
    env.DB.prepare("SELECT key, reached_at reachedAt FROM milestones WHERE user_id = ? AND key LIKE 'word:%'").bind(env.uid).all<{
      key: string;
      reachedAt: number;
    }>(),
    // Words first met in the last 7 days that have already left the learning steps.
    env.DB.prepare(
      `SELECT count(*) n FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND i.kind = 'word' AND COALESCE(m.source, '') != 'skipped'
         AND json_extract(m.state, '$.state') = 2
         AND (SELECT min(a.at) FROM attempts a WHERE a.user_id = m.user_id AND a.item_id = m.item_id) >= ?`,
    )
      .bind(env.uid, nowS - 7 * DAY)
      .first<{ n: number }>(),
    env.DB.prepare("SELECT min(at) n FROM attempts WHERE user_id = ?").bind(env.uid).first<{ n: number | null }>(),
    env.DB.prepare("SELECT day, xp, cards, correct, seconds FROM daily WHERE user_id = ? AND day >= ? ORDER BY day")
      .bind(env.uid, weekAgo)
      .all<{
      day: string;
      xp: number;
      cards: number;
      correct: number;
      seconds: number;
    }>(),
  ]);
  const words = known.word ?? 0;
  const at = new Map(reachedRows.results.map((r) => [r.key, r.reachedAt]));
  const wordMilestones = MILESTONES.filter((m) => m.kind === "word");
  const next = wordMilestones.find((m) => !at.has(m.key) && words < m.n) ?? null;
  const span = first?.n ? Math.min(7, Math.max(1, Math.ceil((nowS - first.n) / DAY))) : 1;
  const gained7 = gained?.n ?? 0;
  const perDay = gained7 / span;
  const today = days.results.find((d) => d.day === taipeiDay(now));
  return {
    known: words,
    reached: wordMilestones.map((m) => ({ key: m.key, n: m.n, label: m.label, reachedAt: at.get(m.key) ?? null })),
    next: next ? { key: next.key, n: next.n, label: next.label } : null,
    gained7,
    days: span,
    activeDays: days.results.filter((d) => d.cards > 0).length,
    perDay,
    etaDays: next ? etaDays(words, next.n, perDay) : null,
    today: {
      cards: today?.cards ?? 0,
      correct: today?.correct ?? 0,
      seconds: today?.seconds ?? 0,
      xp: today?.xp ?? 0,
    },
  };
}

async function buildDeck(env: UEnv, seed: number): Promise<BlitzDeck> {
  const [due, dueCount, fresh] = await Promise.all([
    env.DB.prepare(
      `SELECT ${WORD_COLS} FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND i.kind = 'word' AND m.due_at IS NOT NULL AND m.due_at <= unixepoch()
         AND COALESCE(m.source, '') != 'skipped'
       ORDER BY m.due_at, i.id LIMIT ?`,
    )
      .bind(env.uid, MAX_DUE + 20)
      .all<WordRow>(),
    env.DB.prepare(
      `SELECT count(*) n FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.user_id = ? AND i.kind = 'word' AND m.due_at IS NOT NULL AND m.due_at <= unixepoch()
         AND COALESCE(m.source, '') != 'skipped'`,
    )
      .bind(env.uid)
      .first<{ n: number }>(),
    // Never met and not skipped: a skipped word has a mastery row, so it is left out here too.
    env.DB.prepare(
      `SELECT ${WORD_COLS} FROM items i LEFT JOIN mastery m ON m.item_id = i.id AND m.user_id = ?
       WHERE i.kind = 'word' AND m.item_id IS NULL AND COALESCE(i.gloss, '') != ''
       ORDER BY ${LEVEL_SQL}, ${RANK_SQL}, i.id LIMIT ?`,
    )
      .bind(env.uid, MAX_NEW * 2)
      .all<WordRow>(),
  ]);

  // Wrong options: words around the levels in play, commonest first.
  const levels = [...due.results, ...fresh.results].map(levelOf).filter((l) => l < NO_LEVEL);
  const lo = levels.length ? Math.min(...levels) : 1;
  const hi = levels.length ? Math.max(...fresh.results.map(levelOf).filter((l) => l < NO_LEVEL), lo) : 2;
  const pool = await env.DB.prepare(
    `SELECT ${WORD_COLS} FROM items i
     WHERE i.kind = 'word' AND COALESCE(i.gloss, '') != '' AND ${LEVEL_SQL} BETWEEN ? AND ?
     ORDER BY ${RANK_SQL}, i.id LIMIT ?`,
  )
    .bind(Math.max(1, lo - 1), hi + 1, POOL_SIZE)
    .all<WordRow>();

  // Characters of the new words, for the teach-card hint.
  const wanted = [...new Set(fresh.results.slice(0, MAX_NEW + 10).flatMap((w) => [...w.trad].filter(isHan)))];
  const charRows = await selectIn<CharRow>(
    env,
    (holes) => `SELECT trad, gloss, data FROM items WHERE kind = 'char' AND trad IN (${holes})`,
    wanted,
  );

  const [bests, splits] = await Promise.all([bestsOf(env), splitsBoard(env)]);
  return {
    seed,
    words: buildWords({
      due: due.results,
      fresh: fresh.results,
      pool: pool.results,
      chars: new Map(charRows.map((c) => [c.trad, c])),
      seed,
      maxDue: MAX_DUE,
      maxNew: MAX_NEW,
    }),
    dueCount: dueCount?.n ?? 0,
    bests,
    splits,
  };
}

// ---------- finishing a run (pure part) ----------

const MAX_ANSWERS = 600;
const MAX_ANSWER_MS = 60_000;
const XP: Record<string, number> = { easy: 5, good: 4, hard: 3, again: 1 };

/** Drop anything malformed from a posted answer log. */
export function cleanAnswers(raw: unknown): BlitzAnswer[] {
  if (!Array.isArray(raw)) return [];
  const out: BlitzAnswer[] = [];
  for (const a of raw.slice(0, MAX_ANSWERS) as Array<Partial<BlitzAnswer> | null>) {
    if (!a || !Number.isInteger(a.id) || !isCardType(a.type) || typeof a.correct !== "boolean") continue;
    const ms = typeof a.ms === "number" && Number.isFinite(a.ms) ? a.ms : MAX_ANSWER_MS;
    out.push({
      id: a.id as number,
      type: a.type,
      correct: a.correct,
      ms: Math.min(MAX_ANSWER_MS, Math.max(0, Math.round(ms))),
    });
  }
  return out;
}

/** One attempt per answer, in order: speed sets the grade, a miss is "again".
 *  Two answers are held to "good" however fast they were, because speed there
 *  is short-term memory, not knowing the word: the first answer to a word met
 *  for the first time in this run (its teach card was seconds ago), and the
 *  answer straight after a miss. */
export function attemptsFor(answers: readonly BlitzAnswer[], fresh: ReadonlySet<number> = new Set()): AttemptInput[] {
  const last = new Map<number, boolean>(); // how each word's previous answer in this run went
  return answers.map((a, i) => {
    let grade = gradeFor(a.correct, a.ms);
    const firstSight = fresh.has(a.id) && !last.has(a.id);
    if (grade === "easy" && (firstSight || last.get(a.id) === false)) grade = "good";
    last.set(a.id, a.correct);
    return {
      exerciseType: `blitz_${a.type}`,
      exerciseId: `b${i}`,
      itemIds: [a.id],
      correct: a.correct,
      grade,
      xp: XP[grade],
      detail: { ms: a.ms, grade },
    };
  });
}

// ---------- routes ----------

blitz.get("/deck", async (c) => {
  const asked = Number(c.req.query("seed"));
  const seed = Number.isInteger(asked) && asked > 0 ? asked : randomSeed();
  return c.json(await buildDeck(ue(c), seed));
});

blitz.get("/splits", async (c) => {
  const env = ue(c);
  return c.json({ bests: await bestsOf(env), splits: await splitsBoard(env) });
});

blitz.post("/finish", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Partial<FinishBody> | null;
  if (!body || !isRoundSeconds(body.seconds) || typeof body.key !== "string" || !/^[\w-]{8,64}$/.test(body.key)) {
    return c.json({ error: "key, seconds (60 | 90 | 120) and answers required" }, 400);
  }
  const env = ue(c);
  const seconds = body.seconds;
  let answers = cleanAnswers(body.answers);

  // Only words are rated here.
  const ids = [...new Set(answers.map((a) => a.id))];
  const words = new Set(
    (
      await selectIn<{ id: number }>(
        env,
        (holes) => `SELECT id FROM items WHERE kind = 'word' AND id IN (${holes})`,
        ids,
      )
    ).map((r) => r.id),
  );
  answers = answers.filter((a) => words.has(a.id));
  const score = scoreRun(answers);

  // A retried post (the reply was lost on a bad connection) is recorded once.
  const prior = await env.DB.prepare(
    "SELECT new_items FROM runs WHERE user_id = ? AND mode = 'blitz' AND json_extract(detail, '$.key') = ? LIMIT 1",
  )
    .bind(env.uid, body.key)
    .first<{ new_items: number }>();
  if (prior) {
    const result: FinishResult = {
      ...score,
      newWords: prior.new_items,
      pb: { score: false, combo: false, correct: false },
      bests: await bestsOf(env),
      milestones: [],
      splits: await splitsBoard(env),
      duplicate: true,
    };
    return c.json(result);
  }

  const before = await bestsOf(env);
  // In chunks like selectIn, with the user bound first.
  const met = new Set<number>();
  const wordIds = [...words];
  for (let i = 0; i < wordIds.length; i += 80) {
    const part = wordIds.slice(i, i + 80);
    const res = await env.DB.prepare(`SELECT item_id FROM mastery WHERE user_id = ? AND item_id IN (${part.map(() => "?").join(",")})`)
      .bind(env.uid, ...part)
      .all<{ item_id: number }>();
    for (const r of res.results) met.add(r.item_id);
  }
  const fresh = new Set([...words].filter((id) => !met.has(id)));
  const newWords = fresh.size;

  const ms = Math.min(15 * 60_000, Math.max(0, Math.round(Number(body.ms) || seconds * 1000)));
  const attempts = attemptsFor(answers, fresh);
  const { milestones } = await recordAttempts(env, attempts, { seconds: ms / 1000 });

  const grades: Record<string, number> = { easy: 0, good: 0, hard: 0, again: 0 };
  for (const a of attempts) grades[a.grade ?? "good"]! += 1;
  await env.DB.prepare(
    "INSERT INTO runs (user_id, mode, ms, score, answered, correct, max_combo, new_items, detail) VALUES (?,'blitz',?,?,?,?,?,?,?)",
  )
    .bind(
      env.uid,
      ms,
      score.score,
      score.answered,
      score.correct,
      score.maxCombo,
      newWords,
      JSON.stringify({
        key: body.key,
        seconds,
        grades,
        missed: [...new Set(answers.filter((a) => !a.correct).map((a) => a.id))],
      }),
    )
    .run();

  const best = before[seconds];
  const result: FinishResult = {
    ...score,
    newWords,
    // The first run of a length sets the bar; it is not a "new best".
    pb: {
      score: !!best && score.score > best.score,
      combo: !!best && score.maxCombo > best.maxCombo,
      correct: !!best && score.correct > best.correct,
    },
    bests: await bestsOf(env),
    milestones,
    splits: await splitsBoard(env),
  };
  return c.json(result);
});
