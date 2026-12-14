// /api/radicals — routes for the radicals mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const radicals = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
radicals.get("/", (c) => c.json({ mode: "radicals", ready: false }));
