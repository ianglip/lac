import { Hono } from "hono";
import { safeEqual } from "../../shared/auth";

export type Env = {
  DB: D1Database;
  AUDIO: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_TOKEN: string;
};

const app = new Hono<{ Bindings: Env }>();

// Every /api route requires the private access token (single-user app).
app.use("/api/*", async (c, next) => {
  const header = c.req.header("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!c.env.ACCESS_TOKEN || !(await safeEqual(token, c.env.ACCESS_TOKEN))) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

app.get("/api/health", (c) =>
  c.json({ ok: true, service: "lac", now: new Date().toISOString() }),
);

app.notFound((c) => c.json({ error: "not found" }, 404));

export default app;
