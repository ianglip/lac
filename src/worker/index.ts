import { Hono } from "hono";
import { safeEqual } from "../../shared/auth";
import { buildKitBytes, collectAudioKeys, type KitHeader } from "../../shared/kit";
import { Pack } from "../../shared/schemas";
import { applyReview, initSeen } from "../../shared/srs";
import { advanceCourse, generateCourseLesson, getCourse, initCourse } from "./course";
import { generateTopicPack, voiceBatch } from "./generate";
import { buildReviewPack, reviewSummary } from "./review";
import { getOrSynthesize } from "./tts-cache";

export type Env = {
  DB: D1Database;
  AUDIO: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_TOKEN: string;
  // Provider keys (worker secrets; optional until their phase lands)
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  DASHSCOPE_API_KEY?: string;
  AZURE_SPEECH_KEY?: string;
  AZURE_SPEECH_REGION?: string;
  // Config knobs
  TTS_PROVIDER?: string;
  TTS_VOICE?: string;
  GEN_MODEL?: string;
};

const app = new Hono<{ Bindings: Env }>();

const COOKIE = "lac_t";

function cookieToken(c: { req: { header: (n: string) => string | undefined } }): string {
  const raw = c.req.header("cookie") ?? "";
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]!) : "";
}

// Every /api route requires the private access token (single-user app),
// via Authorization: Bearer …  or the session cookie (for <audio> etc.).
app.use("/api/*", async (c, next) => {
  const header = c.req.header("authorization") ?? "";
  const bearer = header.replace(/^Bearer\s+/i, "");
  const token = bearer || cookieToken(c);
  if (!c.env.ACCESS_TOKEN || !(await safeEqual(token, c.env.ACCESS_TOKEN))) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

app.get("/api/health", (c) =>
  c.json({ ok: true, service: "lac", now: new Date().toISOString() }),
);

// Establish the cookie session (bearer already validated by middleware).
app.post("/api/session", (c) => {
  const secure = new URL(c.req.url).protocol === "https:" ? "; Secure" : "";
  c.header(
    "Set-Cookie",
    `${COOKIE}=${encodeURIComponent(c.env.ACCESS_TOKEN)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=31536000`,
  );
  return c.json({ ok: true });
});

app.delete("/api/session", (c) => {
  c.header("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  return c.json({ ok: true });
});

// Cached TTS audio out of R2. Keys are constrained to the tts/ prefix.
app.get("/api/audio/*", async (c) => {
  const key = c.req.path.replace(/^\/api\/audio\//, "");
  if (!key.startsWith("tts/") || key.includes("..")) {
    return c.json({ error: "bad key" }, 400);
  }
  const obj = await c.env.AUDIO.get(key);
  if (!obj) return c.json({ error: "not found" }, 404);
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});

// Synthesize (or fetch cached) speech for a piece of text.
app.post("/api/tts", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    text?: string;
    pace?: "normal" | "slow";
  } | null;
  const text = body?.text?.trim();
  if (!text || text.length > 300) return c.json({ error: "text required (≤300 chars)" }, 400);
  const pace = body?.pace === "slow" ? "slow" : "normal";
  const key = await getOrSynthesize(c.env, text, pace);
  return c.json({ key, url: `/api/audio/${key}` });
});

// ---------- packs ----------

async function rev8(data: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return [...new Uint8Array(digest).slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

app.get("/api/pack/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "bad id" }, 400);
  const row = await c.env.DB.prepare(
    "SELECT id, kind, title, topic, status, data, created_at FROM packs WHERE id = ?",
  )
    .bind(id)
    .first<{ id: number; kind: string; title: string; topic: string | null; status: string; data: string; created_at: number }>();
  if (!row) return c.json({ error: "not found" }, 404);
  return c.json({ ...row, rev: await rev8(row.data), data: JSON.parse(row.data) });
});

// Recent playable lessons (for the Home list + kit prefetch).
app.get("/api/packs/recent", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, kind, title, topic, status, data, created_at FROM packs
     WHERE kind IN ('lesson','topic') AND status = 'ready'
     ORDER BY id DESC LIMIT 10`,
  ).all<{ id: number; kind: string; title: string; topic: string | null; status: string; data: string; created_at: number }>();
  const out = [];
  for (const r of rows.results) {
    out.push({
      id: r.id,
      kind: r.kind,
      title: r.title,
      topic: r.topic,
      created_at: r.created_at,
      rev: await rev8(r.data),
    });
  }
  return c.json({ packs: out });
});

// Full lesson kit: pack JSON + all audio in one immutable, cacheable file.
app.get("/api/pack/:id/kit", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "bad id" }, 400);
  const row = await c.env.DB.prepare("SELECT data FROM packs WHERE id = ?")
    .bind(id)
    .first<{ data: string }>();
  if (!row) return c.json({ error: "not found" }, 404);
  const pack = JSON.parse(row.data) as { exercises: Array<Record<string, unknown>> };
  const rev = await rev8(row.data);

  const keys = collectAudioKeys(pack);
  const entries: KitHeader["audio"] = [];
  const blobs: Uint8Array[] = [];
  let off = 0;
  for (const key of keys) {
    const obj = await c.env.AUDIO.get(key);
    if (!obj) continue; // client falls back to /api/audio for missing clips
    const bytes = new Uint8Array(await obj.arrayBuffer());
    entries.push({
      key,
      off,
      len: bytes.byteLength,
      mime: obj.httpMetadata?.contentType ?? "audio/mpeg",
    });
    blobs.push(bytes);
    off += bytes.byteLength;
  }
  const bytes = buildKitBytes({ v: 1, packId: id, rev, pack, audio: entries }, blobs);
  return new Response(bytes.buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      ETag: `"${rev}"`,
    },
  });
});

// Upsert a pack (used by authoring scripts now, the generator later).
app.post("/api/pack", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { id?: number; pack?: unknown } | null;
  const parsed = Pack.safeParse(body?.pack);
  if (!parsed.success) {
    return c.json({ error: "invalid pack", issues: parsed.error.issues.slice(0, 5) }, 400);
  }
  const pack = parsed.data;
  const json = JSON.stringify(pack);
  if (body?.id) {
    await c.env.DB.prepare(
      "INSERT INTO packs (id, kind, title, topic, status, data) VALUES (?,?,?,?, 'ready', ?) " +
        "ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, title=excluded.title, topic=excluded.topic, status='ready', data=excluded.data",
    )
      .bind(body.id, pack.kind, pack.title, pack.topic ?? null, json)
      .run();
    return c.json({ id: body.id });
  }
  const res = await c.env.DB.prepare(
    "INSERT INTO packs (kind, title, topic, status, data) VALUES (?,?,?, 'ready', ?)",
  )
    .bind(pack.kind, pack.title, pack.topic ?? null, json)
    .run();
  return c.json({ id: res.meta.last_row_id });
});

// ---------- attempts ----------

app.post("/api/attempts", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    packId?: number;
    exerciseId?: string;
    exerciseType?: string;
    itemIds?: number[];
    correct?: boolean;
    detail?: unknown;
  } | null;
  if (!body?.exerciseType || typeof body.correct !== "boolean") {
    return c.json({ error: "exerciseType and correct required" }, 400);
  }
  const itemIds = (body.itemIds ?? []).filter((n) => Number.isInteger(n));
  const detail = JSON.stringify({ exerciseId: body.exerciseId, ...(body.detail as object | undefined) });
  const stmts = [
    c.env.DB.prepare(
      "INSERT INTO attempts (pack_id, item_id, exercise_type, correct, detail) VALUES (?,?,?,?,?)",
    ).bind(body.packId ?? null, itemIds[0] ?? null, body.exerciseType, body.correct ? 1 : 0, detail),
  ];
  if (!body.correct) {
    for (const itemId of itemIds) {
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO error_bank (item_id, exercise_type, count, last_at) VALUES (?,?,1,unixepoch()) " +
            "ON CONFLICT(item_id, exercise_type) DO UPDATE SET count = count + 1, last_at = unixepoch()",
        ).bind(itemId, body.exerciseType),
      );
    }
  }

  // FSRS mastery update per item. Teaching cards only initialize (first sight);
  // graded exercises always review.
  if (itemIds.length > 0) {
    const isCard = (body.detail as { card?: boolean } | undefined)?.card === true;
    const now = new Date();
    const placeholders = itemIds.map(() => "?").join(",");
    const existing = await c.env.DB.prepare(
      `SELECT item_id, state FROM mastery WHERE item_id IN (${placeholders})`,
    )
      .bind(...itemIds)
      .all<{ item_id: number; state: string }>();
    const prevById = new Map(existing.results.map((r) => [r.item_id, r.state]));
    for (const itemId of itemIds) {
      const prev = prevById.get(itemId) ?? null;
      if (isCard && prev) continue; // re-reading a card doesn't reschedule
      const next = isCard ? initSeen(now) : applyReview(prev, body.correct, now);
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO mastery (item_id, state, due_at, last_review_at, source) VALUES (?,?,?,unixepoch(),'session') " +
            "ON CONFLICT(item_id) DO UPDATE SET state=excluded.state, due_at=excluded.due_at, last_review_at=unixepoch()",
        ).bind(itemId, next.card, next.dueAt),
      );
    }
  }
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

// ---------- items & reviews ----------

// Resolve traditional forms to item ids (words preferred, then chars).
app.get("/api/items/resolve", async (c) => {
  const trads = (c.req.query("trads") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (trads.length === 0 || trads.length > 200) return c.json({ error: "trads=a,b,c (≤200)" }, 400);
  const placeholders = trads.map(() => "?").join(",");
  const rows = await c.env.DB.prepare(
    `SELECT id, kind, trad FROM items WHERE trad IN (${placeholders}) AND kind IN ('word','char')`,
  )
    .bind(...trads)
    .all<{ id: number; kind: string; trad: string }>();
  const map: Record<string, number> = {};
  for (const r of rows.results) {
    if (r.kind === "word" || !(r.trad in map)) map[r.trad] = r.id;
  }
  return c.json({ items: map });
});

app.get("/api/review/summary", async (c) => c.json(await reviewSummary(c.env)));

// ---------- course ----------

app.get("/api/course", async (c) => c.json(await getCourse(c.env)));

app.post("/api/course/init", async (c) => {
  if (!c.env.ANTHROPIC_API_KEY) return c.json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
  try {
    return c.json(await initCourse(c.env));
  } catch (err) {
    return c.json({ error: `course init failed: ${String(err).slice(0, 400)}` }, 502);
  }
});

app.post("/api/course/lesson", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { unit?: number; lesson?: number } | null;
  if (!Number.isInteger(body?.unit) || !Number.isInteger(body?.lesson)) {
    return c.json({ error: "unit and lesson required" }, 400);
  }
  try {
    return c.json(await generateCourseLesson(c.env, body!.unit!, body!.lesson!));
  } catch (err) {
    return c.json({ error: `lesson generation failed: ${String(err).slice(0, 400)}` }, 502);
  }
});

app.post("/api/course/advance", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { unit?: number; lesson?: number } | null;
  if (!Number.isInteger(body?.unit) || !Number.isInteger(body?.lesson)) {
    return c.json({ error: "unit and lesson required" }, 400);
  }
  return c.json(await advanceCourse(c.env, body!.unit!, body!.lesson!));
});

// Temporary diagnostics for generation-path failures.
app.post("/api/debug/gen", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    system?: string;
    user?: string;
  } | null;
  const started = Date.now();
  try {
    const { callClaude } = await import("./generate");
    const text = await callClaude(c.env, body?.system ?? "Reply tersely.", body?.user ?? "Say OK");
    return c.json({ ok: true, ms: Date.now() - started, head: text.slice(0, 120) });
  } catch (err) {
    const e = err as { status?: number; message?: string; headers?: Record<string, string>; requestID?: string };
    return c.json({
      ok: false,
      ms: Date.now() - started,
      status: e.status,
      requestID: e.requestID,
      message: String(e.message).slice(0, 300),
      headers: e.headers ? JSON.stringify(e.headers).slice(0, 400) : undefined,
    });
  }
});

// ---------- topic-of-the-day generation ----------

app.post("/api/topic/generate", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { topic?: string } | null;
  const topic = body?.topic?.trim();
  if (!topic || topic.length > 200) return c.json({ error: "topic required (≤200 chars)" }, 400);
  if (!c.env.ANTHROPIC_API_KEY) return c.json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
  try {
    return c.json(await generateTopicPack(c.env, topic));
  } catch (err) {
    return c.json({ error: `generation failed: ${String(err).slice(0, 400)}` }, 502);
  }
});

app.post("/api/pack/:id/voice", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "bad id" }, 400);
  try {
    return c.json(await voiceBatch(c.env, id));
  } catch (err) {
    return c.json({ error: String(err).slice(0, 400) }, 502);
  }
});

app.post("/api/review/start", async (c) => {
  const built = await buildReviewPack(c.env);
  if (!built) return c.json({ empty: true });
  return c.json(built);
});

app.notFound((c) => c.json({ error: "not found" }, 404));

export default app;
