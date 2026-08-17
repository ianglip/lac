import { useSettings } from "./store";

const NAMES = ["correct", "wrong", "complete", "tap", "record-start", "record-stop"] as const;
export type SfxName = (typeof NAMES)[number];

const cache = new Map<SfxName, HTMLAudioElement>();

export function preloadSfx(): void {
  for (const n of NAMES) {
    if (cache.has(n)) continue;
    const a = new Audio(`/sfx/${n}.wav`);
    a.preload = "auto";
    cache.set(n, a);
  }
}

export function playSfx(name: SfxName): void {
  if (!useSettings.getState().sound) return;
  const a = cache.get(name) ?? new Audio(`/sfx/${name}.wav`);
  cache.set(name, a);
  a.currentTime = 0;
  void a.play().catch(() => {});
}
