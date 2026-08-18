// Publish a pack JSON: fill zhuyin from pinyin, synthesize + cache audio for
// every sentence via the deployed /api/tts, validate, upsert to D1.
// Run: npx tsx scripts/put-pack.ts data/packs/demo.json 1 [--base http://localhost:8787]
import fs from "node:fs";
import { anyPinyinToZhuyin } from "../shared/pinyin";
import { Pack, type Sentence, type Token } from "../shared/schemas";
import { loadDevVars } from "./env";

const [file, idArg] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const baseFlag = process.argv.indexOf("--base");
const BASE = baseFlag > -1 ? process.argv[baseFlag + 1]! : "https://lac.entropydash.workers.dev";
if (!file) throw new Error("usage: put-pack.ts <pack.json> [id] [--base url]");

const vars = loadDevVars();
const TOKEN = vars.ACCESS_TOKEN;
if (!TOKEN) throw new Error("ACCESS_TOKEN missing from .dev.vars");

const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;

function fillToken(tok: Token): Token {
  if (tok.p && !tok.z) {
    const z = anyPinyinToZhuyin(tok.p);
    if (z) tok.z = z;
  }
  return tok;
}

async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

let synthCount = 0;
async function fillSentence(s: Sentence): Promise<void> {
  s.tokens.forEach(fillToken);
  const text = s.tokens.map((t) => t.t).join("");
  const spoken = /[。？！，]$/.test(text) ? text : text + "。";
  if (!s.audio) {
    s.audio = (await apiPost<{ key: string }>("/api/tts", { text: spoken, pace: "normal" })).key;
    synthCount++;
  }
  if (!s.audioSlow) {
    s.audioSlow = (await apiPost<{ key: string }>("/api/tts", { text: spoken, pace: "slow" })).key;
    synthCount++;
  }
  console.log(`  ♪ ${text}`);
}

/** Word-level clips (sound cards, listening drills) are spoken bare, so the
 *  cache key matches what the player asks /api/tts for. */
async function fillClip(target: { audio?: string; audioSlow?: string }, text: string) {
  if (!target.audio) {
    target.audio = (await apiPost<{ key: string }>("/api/tts", { text, pace: "normal" })).key;
    synthCount++;
  }
  if (!target.audioSlow) {
    target.audioSlow = (await apiPost<{ key: string }>("/api/tts", { text, pace: "slow" })).key;
    synthCount++;
  }
  console.log(`  ♪ ${text}`);
}

// Walk every exercise shape.
for (const ex of raw.exercises as Array<Record<string, unknown>>) {
  if (ex.sentence) await fillSentence(ex.sentence as Sentence);
  if (Array.isArray(ex.examples)) for (const s of ex.examples as Sentence[]) await fillSentence(s);
  if (ex.type === "sound_card") {
    const word = fillToken(ex.word as Token);
    if (Array.isArray(ex.chars)) (ex.chars as Token[]).forEach(fillToken);
    await fillClip(ex as { audio?: string; audioSlow?: string }, word.t);
  }
  if (ex.type === "listen_choice") {
    await fillClip(ex as { audio?: string; audioSlow?: string }, ex.text as string);
  }
  if (Array.isArray(ex.bank)) {
    for (const t of ex.bank as Array<Token | string>) {
      if (typeof t === "object") fillToken(t);
    }
  }
  if (Array.isArray(ex.options)) (ex.options as Token[]).forEach(fillToken);
  if (Array.isArray(ex.pairs)) for (const p of ex.pairs as Array<{ zh: Token }>) fillToken(p.zh);
}

// Attribute exercises to items (answer-side Chinese only) so attempts feed FSRS.
const HAN = /[㐀-鿿]/;
const perExercise: Array<{ ex: Record<string, unknown>; trads: string[] }> = [];
const all = new Set<string>();
for (const ex of raw.exercises as Array<Record<string, unknown>>) {
  const trads = new Set<string>();
  const addTok = (t?: { t?: string }) => {
    const v = t?.t;
    if (v && HAN.test(v)) trads.add(v);
  };
  if (ex.sentence && ex.type !== "pattern_card") {
    (ex.sentence as Sentence).tokens.forEach(addTok);
  }
  if (Array.isArray(ex.pairs)) for (const p of ex.pairs as Array<{ zh: Token }>) addTok(p.zh);
  if (ex.type === "choice_word" && typeof ex.answer === "string") trads.add(ex.answer);
  if (ex.type === "choice_gloss") addTok(ex.word as Token);
  // sound_card is exposure, not recall — deliberately unattributed.
  if (ex.type === "listen_choice" && typeof ex.text === "string" && HAN.test(ex.text)) {
    trads.add(ex.text);
  }
  if (ex.type === "etym_card" && typeof ex.char === "string") trads.add(ex.char);
  perExercise.push({ ex, trads: [...trads] });
  for (const t of trads) all.add(t);
}
if (all.size > 0) {
  const res = await fetch(
    `${BASE}/api/items/resolve?trads=${encodeURIComponent([...all].join(","))}`,
    { headers: { Authorization: `Bearer ${TOKEN}` } },
  );
  if (!res.ok) throw new Error(`resolve ${res.status}: ${await res.text()}`);
  const { items } = (await res.json()) as { items: Record<string, number> };
  for (const { ex, trads } of perExercise) {
    const ids = trads.map((t) => items[t]).filter((n): n is number => typeof n === "number");
    if (ids.length) ex.itemIds = ids;
  }
  console.log(`item attribution: ${Object.keys(items).length}/${all.size} trads resolved`);
}

const parsed = Pack.parse(raw);
const id = idArg ? Number(idArg) : undefined;
const result = await apiPost<{ id: number }>("/api/pack", { id, pack: parsed });
console.log(`\npack upserted: id=${result.id}, ${parsed.exercises.length} exercises, ${synthCount} clips synthesized`);
