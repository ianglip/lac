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

// Walk every exercise shape.
for (const ex of raw.exercises as Array<Record<string, unknown>>) {
  if (ex.sentence) await fillSentence(ex.sentence as Sentence);
  if (Array.isArray(ex.examples)) for (const s of ex.examples as Sentence[]) await fillSentence(s);
  if (Array.isArray(ex.bank)) {
    for (const t of ex.bank as Array<Token | string>) {
      if (typeof t === "object") fillToken(t);
    }
  }
  if (Array.isArray(ex.options)) (ex.options as Token[]).forEach(fillToken);
  if (Array.isArray(ex.pairs)) for (const p of ex.pairs as Array<{ zh: Token }>) fillToken(p.zh);
}

const parsed = Pack.parse(raw);
const id = idArg ? Number(idArg) : undefined;
const result = await apiPost<{ id: number }>("/api/pack", { id, pack: parsed });
console.log(`\npack upserted: id=${result.id}, ${parsed.exercises.length} exercises, ${synthCount} clips synthesized`);
