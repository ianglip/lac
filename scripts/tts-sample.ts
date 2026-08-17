// Voice A/B: synthesize the same Taiwan-flavored sentences with each available
// provider so Ian can pick by ear. Writes data/tts-samples/*.
// Run: npx tsx scripts/tts-sample.ts
import fs from "node:fs";
import path from "node:path";
import { synthesize, type TtsConfig, type TtsProvider } from "../shared/tts";
import { loadDevVars } from "./env";

const OUT = path.join(import.meta.dirname, "..", "data", "tts-samples");
fs.mkdirSync(OUT, { recursive: true });
const keys = loadDevVars();

const SENTENCES = [
  "你好，我想要一個大麥克，內用，謝謝。",
  "垃圾車來了，我們快點把垃圾拿出去丟。",
  "今天下午我要坐捷運去台北車站和朋友見面。",
];

const CANDIDATES: Array<{ provider: TtsProvider; voices: string[] }> = [
  { provider: "openai", voices: ["marin", "coral", "nova"] },
  { provider: "dashscope", voices: ["Cherry", "Serena"] },
];

for (const { provider, voices } of CANDIDATES) {
  let voice: string | null = null;
  // pick the first voice the API accepts
  for (const v of voices) {
    try {
      const cfg: TtsConfig = { provider, voice: v, pace: "normal" };
      const r = await synthesize("好", cfg, keys);
      if (r.audio.byteLength > 500) {
        voice = v;
        break;
      }
    } catch (e) {
      console.log(`  ${provider}/${v}: ${(e as Error).message.slice(0, 140)}`);
    }
  }
  if (!voice) {
    console.log(`✗ ${provider}: no working voice, skipping`);
    continue;
  }
  console.log(`✓ ${provider} using voice "${voice}"`);
  for (let i = 0; i < SENTENCES.length; i++) {
    const cfg: TtsConfig = { provider, voice, pace: "normal" };
    const r = await synthesize(SENTENCES[i]!, cfg, keys);
    const file = `${provider}-${voice}-${i + 1}.${r.ext}`;
    fs.writeFileSync(path.join(OUT, file), Buffer.from(r.audio));
    console.log(`  ${file}  ${(r.audio.byteLength / 1024).toFixed(0)} KB`);
  }
  const slow: TtsConfig = { provider, voice, pace: "slow" };
  const r = await synthesize(SENTENCES[0]!, slow, keys);
  fs.writeFileSync(path.join(OUT, `${provider}-${voice}-1-slow.${r.ext}`), Buffer.from(r.audio));
  console.log(`  ${provider}-${voice}-1-slow.${r.ext}`);
}
console.log(`\nsamples in ${OUT}`);
