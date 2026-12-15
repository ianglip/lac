// The device's own Mandarin voice (Web Speech API) — lac's only source of new
// audio, at zero cost. Taiwan voices are preferred: Google TTS cmn-TW on
// Android, "Google 國語（臺灣）" in desktop Chrome, Meijia on iOS.
import { create } from "zustand";
import { useSettings } from "./store";

export type Pace = "normal" | "slow";

/** What is playing right now, and whether this browser can speak Chinese at all. */
export const useVoice = create<{ playing: Pace | null; owner: string | null; missing: boolean; dismissed: boolean }>(
  () => ({ playing: null, owner: null, missing: false, dismissed: false }),
);

const synth: SpeechSynthesis | null =
  typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();

// Lang tags vary by engine: desktop "zh-TW", Android "zh_TW_#Hant", some "cmn-Hant-TW".
// Compare by parts, never by suffix or script: on Android every Traditional-script
// voice carries "Hant", including the Hong Kong and Macao ones.
const parts = (lang: string): string[] => lang.toLowerCase().split(/[-_#]+/).filter(Boolean);
export const isTaiwanLang = (lang: string): boolean => parts(lang).includes("tw");
export const isMandarinLang = (lang: string): boolean => {
  const p = parts(lang);
  // Hong Kong and Macao "Chinese" voices speak Cantonese.
  return (p[0] === "zh" || p[0] === "cmn") && !p.some((x) => x === "hk" || x === "mo" || x === "yue");
};
const isTaiwan = (v: SpeechSynthesisVoice) => isTaiwanLang(v.lang);
const isMandarin = (v: SpeechSynthesisVoice) => isMandarinLang(v.lang);

function refresh(): void {
  if (!synth) return;
  // Taiwan voices first, then any other Mandarin voice as a fallback.
  const all = synth.getVoices().filter(isMandarin);
  voices = [...all.filter(isTaiwan), ...all.filter((v) => !isTaiwan(v))];
  // Voices are listed but none speaks Mandarin: anything said would be gibberish.
  if (synth.getVoices().length > 0) useVoice.setState({ missing: voices.length === 0 });
  for (const fn of listeners) fn();
}

if (synth) {
  refresh();
  // Voices load asynchronously in Chrome: the first getVoices() is often empty.
  synth.addEventListener("voiceschanged", refresh);
}

/** Mandarin voices on this device, Taiwan ones first. */
export function mandarinVoices(): SpeechSynthesisVoice[] {
  return voices;
}

export function onVoicesChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The voice in use: the one picked in settings if it still exists, else the best available. */
export function currentVoice(): SpeechSynthesisVoice | null {
  const wanted = useSettings.getState().voiceURI;
  return voices.find((v) => v.voiceURI === wanted) ?? voices[0] ?? null;
}

/** True when the voice in use is a Taiwan one (else it is a fallback accent). */
export function voiceIsTaiwan(): boolean {
  const v = currentVoice();
  return v ? isTaiwan(v) : false;
}

export function stopSpeech(): void {
  synth?.cancel();
}

/** Speak Chinese text with the device voice. Resolves when it ends (or can't start). */
export function speakText(text: string, pace: Pace = "normal"): Promise<void> {
  return new Promise((resolve) => {
    if (!text.trim()) return resolve();
    if (!synth) {
      useVoice.setState({ missing: true, playing: null });
      return resolve();
    }
    synth.cancel(); // Chrome queues utterances and can stall on a stuck one
    const u = new SpeechSynthesisUtterance(text);
    const voice = currentVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang.replace(/_/g, "-") ?? "zh-TW";
    u.rate = pace === "slow" ? 0.6 : 0.95;
    u.onstart = () => useVoice.setState({ playing: pace, missing: false });
    u.onend = () => {
      if (useVoice.getState().playing === pace) useVoice.setState({ playing: null });
      resolve();
    };
    u.onerror = (e) => {
      // "interrupted"/"canceled": another button took over. "not-allowed": no tap yet (autoplay).
      // Anything else means this browser has no voice that can say it.
      const broken = !["interrupted", "canceled", "not-allowed"].includes(e.error);
      useVoice.setState(broken ? { playing: null, missing: true } : { playing: null });
      resolve();
    };
    synth.speak(u);
  });
}
