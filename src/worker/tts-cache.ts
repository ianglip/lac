import {
  synthesize,
  TTS_DEFAULTS,
  ttsCacheKey,
  type TtsConfig,
  type TtsProvider,
} from "../../shared/tts";
import type { Env } from "./index";

export function ttsConfig(env: Env, pace: "normal" | "slow"): TtsConfig {
  const provider = (env.TTS_PROVIDER ?? "openai") as TtsProvider;
  return {
    provider,
    voice: env.TTS_VOICE ?? TTS_DEFAULTS[provider],
    pace,
  };
}

/** Return the R2 key for this clip, synthesizing and caching it if absent. */
export async function getOrSynthesize(
  env: Env,
  text: string,
  pace: "normal" | "slow",
): Promise<string> {
  const cfg = ttsConfig(env, pace);
  const key = await ttsCacheKey(text, cfg);
  const existing = await env.AUDIO.head(key);
  if (!existing) {
    const result = await synthesize(text, cfg, env);
    await env.AUDIO.put(key, result.audio, {
      httpMetadata: { contentType: result.mime },
    });
  }
  return key;
}
