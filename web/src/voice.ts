// The device's own Mandarin voice (Web Speech API) — lac's only source of new
// audio, at zero cost. Taiwan voices are preferred: Google TTS cmn-TW on
// Android, "Google 國語（臺灣）" in desktop Chrome, Meijia on iOS.
import { useSettings } from "./store";

const synth: SpeechSynthesis | null =
  typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();

// Android reports "zh_TW", desktop "zh-TW"; some engines use "cmn-Hant-TW".
const norm = (lang: string) => lang.replace(/_/g, "-").toLowerCase();
const isTaiwan = (v: SpeechSynthesisVoice) => /(^|-)tw$|hant/.test(norm(v.lang));
const isMandarin = (v: SpeechSynthesisVoice) => /^(zh|cmn)(-|$)/.test(norm(v.lang)) && !/-hk$|yue/.test(norm(v.lang));

function refresh(): void {
  if (!synth) return;
  // Taiwan voices first, then any other Mandarin voice as a fallback.
  const all = synth.getVoices().filter(isMandarin);
  voices = [...all.filter(isTaiwan), ...all.filter((v) => !isTaiwan(v))];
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
export function speakText(text: string, pace: "normal" | "slow" = "normal"): Promise<void> {
  return new Promise((resolve) => {
    if (!synth || !text.trim()) return resolve();
    synth.cancel(); // Chrome queues utterances and can stall on a stuck one
    const u = new SpeechSynthesisUtterance(text);
    const voice = currentVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang.replace(/_/g, "-") ?? "zh-TW";
    u.rate = pace === "slow" ? 0.6 : 0.95;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    synth.speak(u);
  });
}
