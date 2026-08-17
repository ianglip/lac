// One-off: populate items.plain (toneless pinyin search key) for existing rows.
// Run: npx tsx scripts/backfill-plain.ts --local|--remote
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { plainPinyin } from "../shared/pinyin";

const mode = process.argv.includes("--remote") ? "--remote" : "--local";
const tmp = path.join(import.meta.dirname, "..", "data", "seed", "backfill-plain.sql");

const raw = execSync(
  `npx wrangler d1 execute lac --command "SELECT id, pinyin FROM items WHERE pinyin IS NOT NULL AND plain IS NULL" ${mode} --json`,
  { cwd: path.join(import.meta.dirname, ".."), maxBuffer: 64 * 1024 * 1024, encoding: "utf8" },
);
const results = (JSON.parse(raw) as Array<{ results: Array<{ id: number; pinyin: string }> }>)
  .flatMap((q) => q.results);

const lines: string[] = [];
let filled = 0;
for (const r of results) {
  const plain = plainPinyin(r.pinyin);
  if (!plain) continue;
  lines.push(`UPDATE items SET plain='${plain.replace(/'/g, "''")}' WHERE id=${r.id};`);
  filled++;
}
fs.writeFileSync(tmp, lines.join("\n") + "\n");
console.log(`rows: ${results.length}, filled: ${filled} — applying ${mode}…`);
execSync(`npx wrangler d1 execute lac --file ${tmp} ${mode} -y`, {
  cwd: path.join(import.meta.dirname, ".."),
  stdio: "ignore",
});
console.log("done");
