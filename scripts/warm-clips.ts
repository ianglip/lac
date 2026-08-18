// Pre-synthesize the word clips that sound cards need, so a lesson's teaching
// cards speak instantly instead of waiting on the first /api/tts round trip.
// Run: npx tsx scripts/warm-clips.ts 10 12 [--base http://localhost:8787]
import { loadDevVars } from "./env";

const baseFlag = process.argv.indexOf("--base");
const BASE = baseFlag > -1 ? process.argv[baseFlag + 1]! : "https://lac.entropydash.workers.dev";
const ids = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
if (ids.length === 0) throw new Error("usage: warm-clips.ts <packId…> [--base url]");

const TOKEN = loadDevVars().ACCESS_TOKEN;
if (!TOKEN) throw new Error("ACCESS_TOKEN missing from .dev.vars");
const auth = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

let made = 0;
for (const id of ids) {
  const res = await fetch(`${BASE}/api/pack/${id}`, { headers: auth });
  if (!res.ok) {
    console.log(`pack ${id}: ${res.status} — skipped`);
    continue;
  }
  const { data } = (await res.json()) as {
    data: { exercises: Array<{ type: string; word?: { t: string }; audio?: string }> };
  };
  const words = data.exercises
    .filter((e) => e.type === "sound_card" && !e.audio && e.word)
    .map((e) => e.word!.t);
  for (const text of words) {
    for (const pace of ["normal", "slow"] as const) {
      const r = await fetch(`${BASE}/api/tts`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ text, pace }),
      });
      if (r.ok) made++;
    }
    console.log(`  ♪ ${text}`);
  }
  console.log(`pack ${id}: ${words.length} words warmed`);
}
console.log(`\n${made} clips synthesized or already cached`);
