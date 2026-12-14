// /api/build — routes for the build mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const build = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
build.get("/", (c) => c.json({ mode: "build", ready: false }));
