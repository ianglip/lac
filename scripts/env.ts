// Minimal .dev.vars loader for node scripts (KEY=value lines, no expansion).
import fs from "node:fs";
import path from "node:path";

export function loadDevVars(): Record<string, string> {
  const file = path.join(import.meta.dirname, "..", ".dev.vars");
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}
