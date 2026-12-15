// Audio playback. A clip synthesized back when lac used a server voice plays
// from the loaded lesson kit's blob URLs (zero network) or /api/audio/<key>
// (cookie-authenticated). Everything else is spoken by the device's own
// zh-TW voice (voice.ts).
import { kitAudioUrl } from "./kit";
import { speakText, stopSpeech, useVoice, type Pace } from "./voice";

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

/** Play a stored clip. Resolves false when it can't be played. */
export function playClip(key: string | undefined): Promise<boolean> {
  if (!key) return Promise.resolve(false);
  stopSpeech();
  current?.pause();
  const a = elementFor(key);
  current = a;
  a.currentTime = 0;
  return a.play().then(
    () => true,
    () => false,
  );
}

/** Silence whatever is playing (leaving a lesson, moving to the next card). */
export function stopClip(): void {
  current?.pause();
  current = null;
  stopSpeech();
  useVoice.setState({ playing: null });
}

export function preloadClip(key: string | undefined): void {
  if (key) elementFor(key);
}

/**
 * Say `text`: the stored clip when the pack has one, otherwise (or if the clip
 * fails to load) the device voice. Every word and sentence always has a voice.
 */
export async function speak(key: string | undefined, text: string, pace: Pace = "normal"): Promise<void> {
  if (key && (await playClip(key))) {
    const a = current;
    useVoice.setState({ playing: pace });
    if (a) a.onended = a.onpause = () => useVoice.setState({ playing: null });
    return;
  }
  current?.pause();
  await speakText(text, pace);
}
