// TTS clip playback. Clips come from a loaded lesson kit's blob URLs when
// available (zero network), else from /api/audio/<key> (cookie-authenticated).
import { api } from "./api";
import { kitAudioUrl } from "./kit";

const cache = new Map<string, HTMLAudioElement>();
let current: HTMLAudioElement | null = null;

function elementFor(key: string): HTMLAudioElement {
  let a = cache.get(key);
  const src = kitAudioUrl(key) ?? `/api/audio/${key}`;
  if (!a || (a.src !== src && !a.src.endsWith(src))) {
    a = new Audio(src);
    a.preload = "auto";
    cache.set(key, a);
  }
  return a;
}

export function playClip(key: string | undefined): void {
  if (!key) return;
  current?.pause();
  const a = elementFor(key);
  current = a;
  a.currentTime = 0;
  void a.play().catch(() => {});
}

/** Silence whatever clip is playing (leaving a lesson, playing your own take). */
export function stopClip(): void {
  current?.pause();
  current = null;
}

export function preloadClip(key: string | undefined): void {
  if (key) elementFor(key);
}

const synthesized = new Map<string, Promise<string | undefined>>();

/**
 * Play `key` if the pack already has one, else have the worker synthesize the
 * text (cached in R2 from then on). Teaching cards use this so a word always
 * has a voice, even in packs built before voicing ran.
 */
export async function speak(
  key: string | undefined,
  text: string,
  pace: "normal" | "slow" = "normal",
): Promise<void> {
  if (key) {
    playClip(key);
    return;
  }
  const cacheKey = `${pace}:${text}`;
  let pending = synthesized.get(cacheKey);
  if (!pending) {
    pending = api<{ key: string }>("/api/tts", {
      method: "POST",
      body: JSON.stringify({ text, pace }),
    })
      .then((r) => r.key)
      .catch(() => undefined);
    synthesized.set(cacheKey, pending);
  }
  const resolved = await pending;
  if (resolved) playClip(resolved);
}
