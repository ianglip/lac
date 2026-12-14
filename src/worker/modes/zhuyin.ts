// /api/zhuyin — routes for the zhuyin mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const zhuyin = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
zhuyin.get("/", (c) => c.json({ mode: "zhuyin", ready: false }));
