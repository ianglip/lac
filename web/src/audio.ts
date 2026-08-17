// TTS clip playback. Clips are R2 keys served by /api/audio/<key>; the
// session cookie authenticates the request.
const cache = new Map<string, HTMLAudioElement>();
let current: HTMLAudioElement | null = null;

export function playClip(key: string | undefined): void {
  if (!key) return;
  current?.pause();
  let a = cache.get(key);
  if (!a) {
    a = new Audio(`/api/audio/${key}`);
    a.preload = "auto";
    cache.set(key, a);
  }
  current = a;
  a.currentTime = 0;
  void a.play().catch(() => {});
}

export function preloadClip(key: string | undefined): void {
  if (!key || cache.has(key)) return;
  const a = new Audio(`/api/audio/${key}`);
  a.preload = "auto";
  cache.set(key, a);
}
