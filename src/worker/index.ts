import { Hono } from "hono";
import { safeEqual } from "../../shared/auth";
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

app.notFound((c) => c.json({ error: "not found" }, 404));

export default app;
