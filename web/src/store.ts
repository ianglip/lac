import { create } from "zustand";

/**
 * How readings are shown.
 *  - pinyin       tone-marked pinyin
 *  - zhuyin       zhuyin with pinyin underneath (the learning stage)
 *  - zhuyin-only  zhuyin alone, pinyin on tap — unlocked by passing the zhuyin sprint
 *  - off          legacy value, migrated away on load
 */
export type PhoneticMode = "pinyin" | "zhuyin" | "zhuyin-only" | "off";

type Saved = {
  phonetics: PhoneticMode;
  sound: boolean;
  /** Set once the timed zhuyin sprint has been passed. */
  zhuyinUnlocked: boolean;
  /** voiceURI of the chosen device voice; null = best available zh-TW voice. */
  voiceURI: string | null;
};

type Settings = Saved & {
  cyclePhonetics: () => void;
  setPhonetics: (mode: PhoneticMode) => void;
  toggleSound: () => void;
  /** Passing the sprint unlocks zhuyin-only and switches to it. */
  unlockZhuyin: () => void;
  setVoice: (voiceURI: string | null) => void;
};

const KEY = "lac.settings";
const DEFAULTS: Saved = { phonetics: "pinyin", sound: true, zhuyinUnlocked: false, voiceURI: null };
let migrated = false;

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved: Saved = { ...DEFAULTS, ...JSON.parse(raw) };
      // "off" hid every reading — only a passed zhuyin test may hide pinyin.
      if (saved.phonetics === "off" || (saved.phonetics === "zhuyin-only" && !saved.zhuyinUnlocked)) {
        saved.phonetics = "pinyin";
        migrated = true;
      }
      return saved;
    }
  } catch {
    // fall through to defaults
  }
  return { ...DEFAULTS };
}

export const useSettings = create<Settings>((set, get) => ({
  ...load(),
  // Readings never cycle to "off": a character you can't pronounce teaches nothing.
  cyclePhonetics: () => {
    const { phonetics, zhuyinUnlocked } = get();
    const order: PhoneticMode[] = zhuyinUnlocked
      ? ["pinyin", "zhuyin", "zhuyin-only"]
      : ["pinyin", "zhuyin"];
    const next = order[(order.indexOf(phonetics) + 1) % order.length] ?? "pinyin";
    set({ phonetics: next });
    persist();
  },
  setPhonetics: (mode) => {
    set({ phonetics: mode });
    persist();
  },
  toggleSound: () => {
    set({ sound: !get().sound });
    persist();
  },
  unlockZhuyin: () => {
    set({ zhuyinUnlocked: true, phonetics: "zhuyin-only" });
    persist();
  },
  setVoice: (voiceURI) => {
    set({ voiceURI });
    persist();
  },
}));

function persist() {
  const { phonetics, sound, zhuyinUnlocked, voiceURI } = useSettings.getState();
  localStorage.setItem(KEY, JSON.stringify({ phonetics, sound, zhuyinUnlocked, voiceURI }));
}

/** Short label for the reading-mode toggle button. */
export function phoneticsLabel(mode: PhoneticMode): string {
  return mode === "zhuyin-only" ? "ㄅㄆㄇ" : mode === "zhuyin" ? "ㄅㄆ+pīn" : "pīn";
}

// Write the migrated value straight back, so a stored "off" doesn't linger.
if (migrated) persist();
