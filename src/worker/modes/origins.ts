// /api/origins — routes for the origins mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const origins = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
origins.get("/", (c) => c.json({ mode: "origins", ready: false }));
