// Multi-provider TTS behind one interface. Fetch-based — runs in the Worker
// and in node scripts alike. Provider choice + voice are config, not code:
// the audio cache key includes both, so switching providers (e.g. adding
// Azure zh-TW later) just repopulates the cache.

export type TtsProvider = "openai" | "dashscope" | "azure";

export type TtsConfig = {
  provider: TtsProvider;
  voice: string;
  /** "normal" | "slow" — slow is for learner replays. */
  pace: "normal" | "slow";
};

export type TtsKeys = {
  OPENAI_API_KEY?: string;
  DASHSCOPE_API_KEY?: string;
  AZURE_SPEECH_KEY?: string;
  AZURE_SPEECH_REGION?: string;
};

export type TtsResult = { audio: ArrayBuffer; mime: string; ext: string };

export const TTS_DEFAULTS: Record<TtsProvider, string> = {
  openai: "marin",
  dashscope: "Cherry",
  azure: "zh-TW-HsiaoChenNeural",
};

const OPENAI_ACCENT_INSTRUCTIONS =
  "Read the text in natural Taiwanese Mandarin (臺灣國語) — the accent and word " +
  "pronunciations used in Taiwan, not mainland putonghua. Neutral, clear, friendly " +
  "tone for a language learner.";
const OPENAI_SLOW_EXTRA =
  " Speak slowly and deliberately, articulating each syllable clearly, with small pauses between words.";

export async function synthesize(
  text: string,
  cfg: TtsConfig,
  keys: TtsKeys,
): Promise<TtsResult> {
  switch (cfg.provider) {
    case "openai":
      return openaiTts(text, cfg, keys);
    case "dashscope":
      return dashscopeTts(text, cfg, keys);
    case "azure":
      return azureTts(text, cfg, keys);
  }
}

async function openaiTts(text: string, cfg: TtsConfig, keys: TtsKeys): Promise<TtsResult> {
  if (!keys.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY missing");
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${keys.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: cfg.voice,
      input: text,
      response_format: "mp3",
      instructions:
        OPENAI_ACCENT_INSTRUCTIONS + (cfg.pace === "slow" ? OPENAI_SLOW_EXTRA : ""),
    }),
  });
  if (!res.ok) throw new Error(`openai tts ${res.status}: ${await res.text()}`);
  return { audio: await res.arrayBuffer(), mime: "audio/mpeg", ext: "mp3" };
}

async function dashscopeTts(text: string, cfg: TtsConfig, keys: TtsKeys): Promise<TtsResult> {
  if (!keys.DASHSCOPE_API_KEY) throw new Error("DASHSCOPE_API_KEY missing");
  // Try the international endpoint first, then mainland.
  const hosts = ["dashscope-intl.aliyuncs.com", "dashscope.aliyuncs.com"];
  let lastErr = "";
  for (const host of hosts) {
    const res = await fetch(
      `https://${host}/api/v1/services/aigc/multimodal-generation/generation`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${keys.DASHSCOPE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "qwen-tts",
          input: { text, voice: cfg.voice },
        }),
      },
    );
    const body = (await res.json().catch(() => null)) as {
      output?: { audio?: { url?: string } };
      message?: string;
      code?: string;
    } | null;
    if (res.ok && body?.output?.audio?.url) {
      const audioRes = await fetch(body.output.audio.url);
      if (!audioRes.ok) throw new Error(`dashscope audio fetch ${audioRes.status}`);
      return { audio: await audioRes.arrayBuffer(), mime: "audio/wav", ext: "wav" };
    }
    lastErr = `${res.status} ${body?.code ?? ""} ${body?.message ?? ""}`.trim();
  }
  throw new Error(`dashscope tts failed: ${lastErr}`);
}

async function azureTts(text: string, cfg: TtsConfig, keys: TtsKeys): Promise<TtsResult> {
  if (!keys.AZURE_SPEECH_KEY || !keys.AZURE_SPEECH_REGION) {
    throw new Error("Azure Speech not configured (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION)");
  }
  const rate = cfg.pace === "slow" ? ' rate="-30%"' : "";
  const ssml =
    `<speak version="1.0" xml:lang="zh-TW">` +
    `<voice name="${cfg.voice}"><prosody${rate}>${escapeXml(text)}</prosody></voice></speak>`;
  const res = await fetch(
    `https://${keys.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": keys.AZURE_SPEECH_KEY,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
      },
      body: ssml,
    },
  );
  if (!res.ok) throw new Error(`azure tts ${res.status}: ${await res.text()}`);
  return { audio: await res.arrayBuffer(), mime: "audio/mpeg", ext: "mp3" };
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Stable R2 key for a synthesized clip. */
export async function ttsCacheKey(text: string, cfg: TtsConfig): Promise<string> {
  const enc = new TextEncoder().encode(`${cfg.provider}|${cfg.voice}|${cfg.pace}|${text}`);
  const digest = await crypto.subtle.digest("SHA-256", enc);
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const ext = cfg.provider === "dashscope" ? "wav" : "mp3";
  return `tts/${cfg.provider}/${cfg.voice}/${cfg.pace}/${hex.slice(0, 32)}.${ext}`;
}
