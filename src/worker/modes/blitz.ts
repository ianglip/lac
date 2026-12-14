// /api/blitz — routes for the blitz mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const blitz = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
blitz.get("/", (c) => c.json({ mode: "blitz", ready: false }));
