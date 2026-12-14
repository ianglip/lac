// /api/lessons — routes for the lessons mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const lessons = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
lessons.get("/", (c) => c.json({ mode: "lessons", ready: false }));
