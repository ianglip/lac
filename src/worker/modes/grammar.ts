// /api/grammar — routes for the grammar mode. Mounted from src/worker/index.ts.
import { Hono } from "hono";
import type { Env } from "../env";

export const grammar = new Hono<{ Bindings: Env }>();

// Placeholder until the mode is built.
grammar.get("/", (c) => c.json({ mode: "grammar", ready: false }));
