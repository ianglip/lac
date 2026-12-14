import { Hono } from "hono";
import { safeEqual } from "../../shared/auth";
import { buildKitBytes, collectAudioKeys, type KitHeader } from "../../shared/kit";
import { Pack, type ItemData } from "../../shared/schemas";
import { applyRating, GRADES, initSeen, type Grade } from "../../shared/srs";
import type { Env } from "./env";
import { listGlyphs, serveGlyph } from "./glyph";
import { buildHanziPack, strokeData } from "./hanzi";
import { cleanGloss, parseData } from "./lib";
import { blitz } from "./modes/blitz";
import { build } from "./modes/build";
import { grammar } from "./modes/grammar";
import { lessons } from "./modes/lessons";
import { origins } from "./modes/origins";
import { radicals } from "./modes/radicals";
import { zhuyin } from "./modes/zhuyin";
import { checkMilestones, getProgress, recordActivity } from "./progress";
import { buildReviewPack, reviewSummary } from "./review";
import { withSoundCards } from "./teach";

export type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>();

const COOKIE = "lac_t";

function cookieToken(c: { req: { header: (n: string) => string | undefined } }): string {
  const raw = c.req.header("cookie") ?? "";
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]!) : "";
}

// Every /api route requires the private access token (single-user app),
// via Authorization: Bearer …  or the session cookie (for <audio> etc.).
// /api/session/pin is the one unauthenticated route: it exchanges the PIN
// for the session cookie.
app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/session/pin") return next();
  const header = c.req.header("authorization") ?? "";
  const bearer = header.replace(/^Bearer\s+/i, "");
  const token = bearer || cookieToken(c);
  if (!c.env.ACCESS_TOKEN || !(await safeEqual(token, c.env.ACCESS_TOKEN))) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

// PIN login (mobile): correct PIN sets the session cookie. Throttled — 5
// misses locks the route for 10 minutes.
app.post("/api/session/pin", async (c) => {
  if (!c.env.PIN) return c.json({ error: "pin login not configured" }, 404);
  const guardRow = await c.env.DB.prepare("SELECT value FROM settings WHERE key='pin.guard'")
    .first<{ value: string }>();
  const guard = guardRow ? (JSON.parse(guardRow.value) as { fails: number; until: number }) : { fails: 0, until: 0 };
  const now = Math.floor(Date.now() / 1000);
  if (guard.until > now) {
    return c.json({ error: "locked", retryIn: guard.until - now }, 429);
  }
  const body = (await c.req.json().catch(() => null)) as { pin?: string } | null;
  if (!body?.pin || !(await safeEqual(body.pin, c.env.PIN))) {
    const fails = guard.fails + 1;
    const next = fails >= 5 ? { fails: 0, until: now + 600 } : { fails, until: 0 };
    await c.env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('pin.guard', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
      .bind(JSON.stringify(next))
      .run();
    return c.json({ error: "wrong pin" }, 401);
  }
  await c.env.DB.prepare("DELETE FROM settings WHERE key='pin.guard'").run();
  const secure = new URL(c.req.url).protocol === "https:" ? "; Secure" : "";
  c.header(
    "Set-Cookie",
    `${COOKIE}=${encodeURIComponent(c.env.ACCESS_TOKEN)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=31536000`,
  );
  return c.json({ ok: true });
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

// Clips synthesized before lac moved to the device voice, out of R2. Keys are
// constrained to the tts/ prefix.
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

// ---------- packs ----------

// Bump when the teaching layer (withSoundCards) changes what a pack contains:
// kits are cached by rev, so this is what invalidates already-downloaded ones.
const TEACH_REV = "sound1";

async function rev8(data: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data + TEACH_REV));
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
  return c.json({ ...row, rev: await rev8(row.data), data: await taught(c.env, row.data) });
});

/** Parse a stored pack and add sound cards for words not yet drilled.
 *  Older lessons were written before sound cards existed, so this is where
 *  they pick them up. Falls back to the raw JSON if anything is off. */
async function taught(env: Env, data: string): Promise<unknown> {
  try {
    return await withSoundCards(env, Pack.parse(JSON.parse(data)));
  } catch {
    return JSON.parse(data);
  }
}

// The archive: lessons the old Claude generator wrote (Course and Topic of the
// day). Authored lessons live on the lesson path (/api/lessons) instead.
app.get("/api/packs/archive", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, kind, title, topic, status, data, created_at FROM packs
     WHERE kind IN ('lesson','topic') AND COALESCE(topic, '') != 'sounds-primer'
       AND id NOT IN (SELECT id FROM lessons)
     ORDER BY id DESC LIMIT 100`,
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
  const pack = (await taught(c.env, row.data)) as { exercises: Array<Record<string, unknown>> };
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

// Upsert a pack (used by the authoring scripts).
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
    /** Optional finer grade (timed modes); defaults to good / again from `correct`. */
    grade?: Grade;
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
      const grade: Grade = !body.correct
        ? "again"
        : body.grade && GRADES.includes(body.grade) && body.grade !== "again"
          ? body.grade
          : "good";
      const next = isCard ? initSeen(now) : applyRating(prev, grade, now);
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO mastery (item_id, state, due_at, last_review_at, source) VALUES (?,?,?,unixepoch(),'session') " +
            "ON CONFLICT(item_id) DO UPDATE SET state=excluded.state, due_at=excluded.due_at, last_review_at=unixepoch()",
        ).bind(itemId, next.card, next.dueAt),
      );
    }
  }
  await c.env.DB.batch(stmts);

  // Streak, XP and splits. Teaching cards are exposure, not work.
  const isCard = (body.detail as { card?: boolean } | undefined)?.card === true;
  let milestones: string[] = [];
  if (!isCard) {
    await recordActivity(c.env, { xp: body.correct ? 10 : 2, cards: 1, correct: body.correct ? 1 : 0 });
    if (body.correct && itemIds.length > 0) milestones = await checkMilestones(c.env);
  }
  return c.json({ ok: true, milestones });
});

// ---------- progress ----------

app.get("/api/progress", async (c) => c.json(await getProgress(c.env)));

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

// ---------- word bank ----------

app.get("/api/words", async (c) => {
  const q = (c.req.query("q") ?? "").trim().toLowerCase();
  const scope = c.req.query("scope") ?? "known";
  const where: string[] = ["i.kind = 'word'"];
  const binds: unknown[] = [];
  if (scope === "known") where.push("m.item_id IS NOT NULL AND COALESCE(m.source,'') != 'skipped'");
  else if (scope === "skipped") where.push("m.source = 'skipped'");
  if (q) {
    where.push("(i.trad LIKE ?1 OR lower(i.gloss) LIKE ?1 OR i.pinyin LIKE ?1 OR i.zhuyin LIKE ?1 OR i.plain LIKE ?1)");
    binds.push(`%${q}%`);
  }
  const rows = await c.env.DB.prepare(
    `SELECT i.id, i.trad, i.pinyin, i.zhuyin, i.gloss, m.due_at dueAt, m.source, m.last_review_at lastReviewAt
     FROM items i LEFT JOIN mastery m ON m.item_id = i.id
     WHERE ${where.join(" AND ")}
     ORDER BY (m.last_review_at IS NULL), m.last_review_at DESC, i.id LIMIT 60`,
  )
    .bind(...binds)
    .all<{ id: number; trad: string; pinyin: string | null; zhuyin: string | null; gloss: string | null; dueAt: number | null; source: string | null; lastReviewAt: number | null }>();
  return c.json({
    words: rows.results.map((r) => ({ ...r, gloss: r.gloss ? cleanGloss(r.gloss) : null })),
  });
});

// The hand-authored pronunciation primer, so Home can always link to it.
app.get("/api/sounds", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id, title, data FROM packs WHERE topic = 'sounds-primer' ORDER BY id DESC LIMIT 1",
  ).first<{ id: number; title: string; data: string }>();
  if (!row) return c.json({ empty: true });
  return c.json({ id: row.id, title: row.title, rev: await rev8(row.data) });
});

// Skip a word entirely: never taught, never reviewed (undo in the word bank).
app.post("/api/words/skip", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { trad?: string; itemId?: number } | null;
  let itemId = body?.itemId ?? null;
  if (!itemId && body?.trad) {
    const row = await c.env.DB.prepare(
      "SELECT id, kind FROM items WHERE trad = ? AND kind IN ('word','char') ORDER BY CASE kind WHEN 'word' THEN 0 ELSE 1 END LIMIT 1",
    )
      .bind(body.trad)
      .first<{ id: number }>();
    itemId = row?.id ?? null;
  }
  if (!itemId) return c.json({ ok: false, reason: "untracked" });
  await c.env.DB.prepare(
    "INSERT INTO mastery (item_id, state, due_at, source) VALUES (?, '{}', NULL, 'skipped') " +
      "ON CONFLICT(item_id) DO UPDATE SET source='skipped', due_at=NULL",
  )
    .bind(itemId)
    .run();
  return c.json({ ok: true, itemId });
});

app.post("/api/words/unskip", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { itemId?: number } | null;
  if (!Number.isInteger(body?.itemId)) return c.json({ error: "itemId required" }, 400);
  await c.env.DB.prepare("DELETE FROM mastery WHERE item_id = ? AND source = 'skipped'")
    .bind(body!.itemId)
    .run();
  return c.json({ ok: true });
});

// ---------- hanzi practice ----------

app.get("/api/hanzi/:char", async (c) => strokeData(c.env, c.req.param("char")));

// Character info: readings, gloss, components, example words.
app.get("/api/char/:char", async (c) => {
  const ch = c.req.param("char");
  const row = await c.env.DB.prepare(
    "SELECT id, trad, pinyin, zhuyin, gloss, data FROM items WHERE trad = ? AND kind IN ('char','component') ORDER BY CASE kind WHEN 'char' THEN 0 ELSE 1 END LIMIT 1",
  )
    .bind(ch)
    .first<{ id: number; trad: string; pinyin: string | null; zhuyin: string | null; gloss: string | null; data: string | null }>();
  const data = row ? parseData<ItemData>(row) : {};
  const components = row
    ? (
        await c.env.DB.prepare(
          `SELECT k.trad, k.gloss, ic.role FROM item_components ic
           JOIN items k ON k.id = ic.component_item_id
           WHERE ic.char_item_id = ? ORDER BY ic.position`,
        )
          .bind(row.id)
          .all<{ trad: string; gloss: string | null; role: string | null }>()
      ).results
    : [];
  const words = (
    await c.env.DB.prepare(
      `SELECT i.trad, i.pinyin, i.gloss, (m.item_id IS NOT NULL AND COALESCE(m.source,'') != 'skipped') known
       FROM items i LEFT JOIN mastery m ON m.item_id = i.id
       WHERE i.kind='word' AND i.trad LIKE ? AND i.gloss IS NOT NULL
       ORDER BY known DESC, length(i.trad) LIMIT 6`,
    )
      .bind(`%${ch}%`)
      .all<{ trad: string; pinyin: string | null; gloss: string | null; known: number }>()
  ).results.map((w) => ({ ...w, gloss: w.gloss ? cleanGloss(w.gloss) : null }));
  return c.json({
    char: ch,
    pinyin: row?.pinyin ?? null,
    zhuyin: row?.zhuyin ?? null,
    gloss: row?.gloss ? cleanGloss(row.gloss) : null,
    components: components.map((k) => ({ ...k, gloss: k.gloss ? cleanGloss(k.gloss) : null })),
    words,
    simp: data.simp ?? null,
    radical: data.radical ?? null,
    strokes: data.strokes ?? null,
    etym: data.etym ?? null,
    glyphs: await listGlyphs(c.env, ch),
  });
});

// One attested ancient form of a character (oracle / bronze / seal), R2-cached.
app.get("/api/glyph/:char/:form/:n", async (c) =>
  serveGlyph(c.env, c.req.param("char"), c.req.param("form"), c.req.param("n")),
);

app.post("/api/hanzi/practice", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { chars?: string } | null;
  const built = await buildHanziPack(c.env, body?.chars);
  if (!built) return c.json({ empty: true });
  return c.json({ ...built, data: await withSoundCards(c.env, built.data, { max: 8 }) });
});

app.post("/api/review/start", async (c) => {
  const built = await buildReviewPack(c.env);
  if (!built) return c.json({ empty: true });
  // Re-teach the sound of anything he hasn't cleanly answered twice yet.
  return c.json({ ...built, data: await withSoundCards(c.env, built.data, { max: 4 }) });
});

// ---------- modes ----------

app.route("/api/zhuyin", zhuyin);
app.route("/api/radicals", radicals);
app.route("/api/build", build);
app.route("/api/origins", origins);
app.route("/api/blitz", blitz);
app.route("/api/grammar", grammar);
app.route("/api/lessons", lessons);

app.notFound((c) => c.json({ error: "not found" }, 404));

export default app;
