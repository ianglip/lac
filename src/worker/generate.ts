// Topic-of-the-day lesson generation. Client-driven stages keep every request
// comfortably inside Workers limits:
//   1. POST /api/topic/generate  — Claude writes + validates the pack (status 'voicing')
//   2. POST /api/pack/:id/voice  — synthesize audio in small batches until 'ready'
import Anthropic from "@anthropic-ai/sdk";
import { anyPinyinToZhuyin, normalizePinyin, plainPinyin } from "../../shared/pinyin";
import { Pack, type Exercise, type Sentence, type Token } from "../../shared/schemas";
import type { Env } from "./index";
import { withSoundCards } from "./teach";
import { getOrSynthesize } from "./tts-cache";

const HAN = /[㐀-鿿]/;

type VocabEntry = { trad: string; pinyin: string; gloss: string; note?: string; new?: boolean };
type Generated = { title: string; topic: string; vocab: VocabEntry[]; exercises: unknown[] };

const EXERCISE_CONTRACT = `
Exercise object shapes ("id": short unique string; every Chinese token: {"t","p","g"} — "p" tone-marked pinyin with syllables space-separated, "g" short EN gloss; punctuation tokens bare {"t":"，"}):
1 {"id","type":"pattern_card","title","explanation","examples":[Sentence,…1-3]}
2 {"id","type":"translate_to_zh","sentence":Sentence,"bank":[Token…]}          // bank = answer tokens + 2-3 distractors, shuffled
3 {"id","type":"listen_tiles","sentence":Sentence,"bank":[Token…]}             // same bank rule
4 {"id","type":"translate_to_en","sentence":Sentence,"bank":[string…],"answer":[string…]} // EN word tiles + 2-3 distractor words
5 {"id","type":"cloze","sentence":Sentence,"blankIndex":n,"options":[Token,Token,Token],"answer":"trad-of-correct"}
6 {"id","type":"choice_gloss","word":Token,"options":[string×4],"answer":"correct gloss"}
7 {"id","type":"match_pairs","pairs":[{"zh":Token,"en":string}×4-5]}
8 {"id","type":"etym_card","char":"one new char","meaning","components":[{"c","role":"semantic|phonetic|form","gloss"}],"story","storyKind":"attested|mnemonic"}
9 {"id","type":"speak","sentence":Sentence}
Sentence = {"tokens":[Token…],"en":"natural English"}
Tile-exercise sentences (types 2,3): 3-8 tokens, NO punctuation tokens.`;

function systemPrompt(band: string, recent: string[], maxNew: number, skipped: string[]): string {
  return `You are the lesson generator for lac, a private Duolingo-style app teaching Traditional Chinese exactly as used in Taiwan.

LEARNER
- Level: Elementary, ≈TOCFL band ${band} (simple daily sentences, a few hundred characters).
- Reading is far behind comprehension: he cannot yet sound out an unfamiliar character, and tones are still being learned. Assume every character needs its reading given, keep new syllables few, and prefer words whose sound he has already met.
- Recently practiced words — reuse these wherever natural: ${recent.join("、") || "(none yet)"}
- New-word budget: at most ${maxNew} genuinely new content words. List EVERY content word you use in "vocab", flagging the new ones with "new": true.${
    skipped.length ? `\n- The learner has opted out of these words — NEVER use them: ${skipped.join("、")}` : ""
  }

TASK
Write one focused lesson pack (12-15 exercises) for the topic the user gives you: the words, chunks, and patterns they are decently likely to need in that scenario in Taiwan.

RULES
- Traditional characters only. Taiwan usage and pronunciation always (e.g. 捷運 not 地鐵, 垃圾 lèsè, 腳踏車, 內用/外帶, 悠遊卡 — whatever fits the topic). If a word reads differently in Taiwan, use the Taiwan reading in "p".
- Exercise arc: 1 pattern_card teaching the topic's core sentence pattern → alternating drills (translate_to_zh, listen_tiles, cloze, choice_gloss, translate_to_en) → 1 match_pairs of topical vocabulary → 1 etym_card for ONE new character (real component breakdown; storyKind "attested" only if you are confident it is the historical account, otherwise "mnemonic") → 2 speak exercises near the end → close with a 2-3 exchange mini-dialogue as consecutive translate exercises (alternate the counterpart's line as translate_to_en and the learner's reply as translate_to_zh).
- cloze targets the grammar or measure-word decision, 3 options.
- Glosses ≤ 4 words; English "en" natural and colloquial.
${EXERCISE_CONTRACT}

OUTPUT: exactly one JSON object, no prose, no markdown fences:
{"title":"中文 · English","topic":"...","vocab":[{"trad":"雞塊","pinyin":"jī kuài","gloss":"chicken nuggets","new":true,"note":"optional Taiwan-usage note"},…],"exercises":[…]}
"vocab" lists every content word used in the lesson with exactly those field names.`;
}

export async function callClaude(env: Env, system: string, user: string): Promise<string> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const model = env.GEN_MODEL ?? "claude-opus-5";
  const started = Date.now();
  // Streaming keeps bytes flowing so long generations never hit idle timeouts
  // (non-streaming calls were killed with an edge 403 at ~120s).
  const stream = client.beta.messages.stream({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: "user", content: user }],
    // Server-side refusal fallback, recommended default for claude-opus-5.
    ...({ betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as object),
  });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("model declined the request");
  const text = res.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("");
  const inTok = res.usage.input_tokens;
  const outTok = res.usage.output_tokens;
  await env.DB.prepare(
    "INSERT INTO usage_log (provider, op, model, input_tokens, output_tokens, seconds, cost_usd) VALUES ('anthropic','generate',?,?,?,?,?)",
  )
    .bind(model, inTok, outTok, (Date.now() - started) / 1000, (inTok * 5 + outTok * 25) / 1e6)
    .run();
  return text;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object in response");
  return JSON.parse(trimmed.slice(start, end + 1));
}

/** Fill zhuyin, repair banks, drop unverifiable etym components order, dedupe ids. */
function normalizeGenerated(
  gen: Generated,
  kind: "topic" | "lesson" = "topic",
): { pack: Pack; sentences: number } {
  const seenIds = new Set<string>();
  let sentences = 0;

  const fixToken = (tok: Token): Token => {
    if (tok.p) {
      const norm = normalizePinyin(tok.p);
      if (norm) tok.p = norm;
      if (!tok.z) tok.z = anyPinyinToZhuyin(tok.p) ?? undefined;
    }
    return tok;
  };
  const fixSentence = (s: Sentence): Sentence => {
    s.tokens.forEach(fixToken);
    sentences++;
    return s;
  };

  for (const raw of gen.exercises as Array<Record<string, unknown>>) {
    let id = String(raw.id ?? "x");
    while (seenIds.has(id)) id = `${id}x`;
    seenIds.add(id);
    raw.id = id;
    if (!Array.isArray(raw.itemIds)) raw.itemIds = [];
    if (raw.sentence) fixSentence(raw.sentence as Sentence);
    if (Array.isArray(raw.examples)) (raw.examples as Sentence[]).forEach(fixSentence);
    if (Array.isArray(raw.options))
      (raw.options as unknown[]).forEach((o) => {
        if (o && typeof o === "object") fixToken(o as Token);
      });
    if (Array.isArray(raw.pairs)) (raw.pairs as Array<{ zh: Token }>).forEach((p) => fixToken(p.zh));
    if (Array.isArray(raw.bank))
      (raw.bank as unknown[]).forEach((o) => {
        if (o && typeof o === "object") fixToken(o as Token);
      });
    if (raw.type === "choice_gloss" && raw.word) fixToken(raw.word as Token);

    // Tile banks must contain every answer token; punctuation never belongs in tile sentences.
    if ((raw.type === "translate_to_zh" || raw.type === "listen_tiles") && raw.sentence) {
      const s = raw.sentence as Sentence;
      s.tokens = s.tokens.filter((t) => HAN.test(t.t));
      const bank = (raw.bank as Token[]) ?? [];
      for (const tok of s.tokens) {
        if (!bank.some((b) => b.t === tok.t)) bank.push({ ...tok });
      }
      raw.bank = bank;
    }
  }

  const pack = Pack.parse({
    version: 1,
    kind,
    title: gen.title,
    topic: gen.topic,
    exercises: gen.exercises,
  });
  return { pack, sentences };
}

/** Upsert new vocab as items and attribute exercises (answer-side) to item ids. */
async function attributeItems(env: Env, gen: Generated, pack: Pack, topic: string): Promise<void> {
  if (!Array.isArray(gen.vocab)) gen.vocab = [];
  const upserts = gen.vocab
    .filter((v) => v.trad && HAN.test(v.trad))
    .map((v) => {
      const pinyin = normalizePinyin(v.pinyin) ?? v.pinyin;
      // Dedupe by traditional form: a word already in the lexicon (any reading)
      // must not be re-created just because the generator's pinyin differs.
      return env.DB.prepare(
        `INSERT INTO items (kind, trad, pinyin, zhuyin, gloss, data, plain)
         SELECT 'word', ?1, ?2, ?3, ?4, ?5, ?6
         WHERE NOT EXISTS (SELECT 1 FROM items WHERE kind='word' AND trad = ?1)`,
      ).bind(
        v.trad,
        pinyin,
        anyPinyinToZhuyin(v.pinyin),
        v.gloss,
        JSON.stringify({ source: "topic", topic, note: v.note }),
        plainPinyin(v.pinyin),
      );
    });
  if (upserts.length) await env.DB.batch(upserts);

  const wanted = new Set<string>();
  const perExercise: Array<{ ex: Exercise; trads: string[] }> = [];
  for (const ex of pack.exercises) {
    const trads = new Set<string>();
    const addTok = (t?: { t?: string }) => {
      if (t?.t && HAN.test(t.t)) trads.add(t.t);
    };
    if ("sentence" in ex) ex.sentence.tokens.forEach(addTok);
    if (ex.type === "match_pairs") ex.pairs.forEach((p) => addTok(p.zh));
    if (ex.type === "choice_word") trads.add(ex.answer);
    if (ex.type === "choice_gloss") addTok(ex.word);
    if (ex.type === "etym_card") trads.add(ex.char);
    perExercise.push({ ex, trads: [...trads] });
    for (const t of trads) wanted.add(t);
  }
  if (wanted.size === 0) return;
  const list = [...wanted];
  const placeholders = list.map(() => "?").join(",");
  const rows = await env.DB.prepare(
    `SELECT id, kind, trad FROM items WHERE trad IN (${placeholders}) AND kind IN ('word','char')`,
  )
    .bind(...list)
    .all<{ id: number; kind: string; trad: string }>();
  const map: Record<string, number> = {};
  for (const r of rows.results) {
    if (r.kind === "word" || !(r.trad in map)) map[r.trad] = r.id;
  }
  for (const { ex, trads } of perExercise) {
    ex.itemIds = trads.map((t) => map[t]).filter((n): n is number => typeof n === "number");
  }
}

export async function generateTopicPack(
  env: Env,
  topic: string,
  opts?: { kind?: "topic" | "lesson"; extra?: string },
): Promise<{ id: number; sentences: number; title: string }> {
  // Learner context: recently reviewed items.
  const recent = (
    await env.DB.prepare(
      `SELECT i.trad FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE i.kind='word' AND COALESCE(m.source,'') != 'skipped'
       ORDER BY m.last_review_at DESC LIMIT 40`,
    ).all<{ trad: string }>()
  ).results.map((r) => r.trad);
  const skipped = (
    await env.DB.prepare(
      `SELECT i.trad FROM mastery m JOIN items i ON i.id = m.item_id
       WHERE m.source='skipped' LIMIT 60`,
    ).all<{ trad: string }>()
  ).results.map((r) => r.trad);
  const band =
    (await env.DB.prepare("SELECT value FROM settings WHERE key='band'").first<{ value: string }>())
      ?.value ?? "2";

  const system = systemPrompt(band, recent, 8, skipped);
  const userMsg = `Topic: ${topic}${opts?.extra ? `\n\n${opts.extra}` : ""}`;
  let gen: Generated;
  let normalized: { pack: Pack; sentences: number };
  const first = await callClaude(env, system, userMsg);
  try {
    gen = extractJson(first) as Generated;
    normalized = normalizeGenerated(gen, opts?.kind ?? "topic");
  } catch (err) {
    // One repair round: show the model its output and the failure.
    const repaired = await callClaude(
      env,
      system,
      `${userMsg}\n\nYour previous output failed validation:\n${String(err).slice(0, 1500)}\n\nPrevious output:\n${first.slice(0, 12000)}\n\nReturn the corrected complete JSON object only.`,
    );
    gen = extractJson(repaired) as Generated;
    normalized = normalizeGenerated(gen, opts?.kind ?? "topic");
  }

  await attributeItems(env, gen, normalized.pack, topic);
  // Teach the sounds before anything drills them.
  normalized.pack = await withSoundCards(env, normalized.pack);

  const res = await env.DB.prepare(
    "INSERT INTO packs (kind, title, topic, status, data) VALUES (?, ?, ?, 'voicing', ?)",
  )
    .bind(opts?.kind ?? "topic", normalized.pack.title, topic, JSON.stringify(normalized.pack))
    .run();
  return {
    id: res.meta.last_row_id as number,
    sentences: normalized.sentences,
    title: normalized.pack.title,
  };
}

/** Synthesize audio for up to `limit` sentences; returns remaining count. */
export async function voiceBatch(
  env: Env,
  packId: number,
  limit = 6,
): Promise<{ remaining: number; status: string }> {
  const row = await env.DB.prepare("SELECT status, data FROM packs WHERE id=?")
    .bind(packId)
    .first<{ status: string; data: string }>();
  if (!row) throw new Error("pack not found");
  const pack = Pack.parse(JSON.parse(row.data));

  // Anything with its own clip: sentences (spoken as a sentence) and the
  // word-level cards, which are spoken bare so they match the /api/tts key.
  type Voiceable = { spoken: string; target: { audio?: string; audioSlow?: string } };
  const pending: Voiceable[] = [];
  const collect = (spoken: string, target: Voiceable["target"]) => {
    if (!target.audio || !target.audioSlow) pending.push({ spoken, target });
  };
  const asSentence = (s: Sentence) => {
    const text = s.tokens.map((t) => t.t).join("");
    collect(/[。？！，]$/.test(text) ? text : text + "。", s);
  };
  for (const ex of pack.exercises) {
    if ("sentence" in ex) asSentence(ex.sentence);
    if (ex.type === "pattern_card") ex.examples.forEach(asSentence);
    if (ex.type === "sound_card") collect(ex.word.t, ex);
    if (ex.type === "listen_choice") collect(ex.text, ex);
  }

  const batch = pending.slice(0, limit);
  for (const { spoken, target } of batch) {
    if (!target.audio) target.audio = await getOrSynthesize(env, spoken, "normal");
    if (!target.audioSlow) target.audioSlow = await getOrSynthesize(env, spoken, "slow");
  }
  const remaining = pending.length - batch.length;
  const status = remaining === 0 ? "ready" : "voicing";
  await env.DB.prepare("UPDATE packs SET data=?, status=? WHERE id=?")
    .bind(JSON.stringify(pack), status, packId)
    .run();
  return { remaining, status };
}
