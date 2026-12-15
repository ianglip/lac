// Every query on a progress table must be scoped to the signed-in user: a string
// literal in the worker that names one of these tables has to mention user_id.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const PER_USER = ["mastery", "attempts", "error_bank", "milestones", "daily", "runs", "settings", "lesson_done", "sessions"];
const TABLE_RE = new RegExp(`\\b(FROM|JOIN|INTO|UPDATE)\\s+(${PER_USER.join("|")})\\b`, "i");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : [],
  );
}

/** String and template literals (templates whole, ${…} included), with their line. */
function literals(src: string): Array<{ text: string; line: number }> {
  const out: Array<{ text: string; line: number }> = [];
  const re = /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
  for (const m of src.matchAll(re)) out.push({ text: m[0], line: src.slice(0, m.index).split("\n").length });
  return out;
}

test("every SQL literal on a progress table names user_id", () => {
  const bad: string[] = [];
  for (const f of files("src/worker")) {
    const src = readFileSync(f, "utf8").replace(/\/\/[^\n]*/g, (c) => " ".repeat(c.length));
    for (const { text, line } of literals(src)) {
      const m = text.match(TABLE_RE);
      if (!m) continue;
      // sessions is keyed by token, not user: lookups by token_hash are fine.
      if (m[2] === "sessions" && /token_hash/.test(text)) continue;
      if (!/user_id/.test(text)) bad.push(`${f}:${line} ${text.slice(0, 90).replace(/\s+/g, " ")}`);
    }
  }
  expect(bad).toEqual([]);
});
