import { create } from "zustand";

export type PhoneticMode = "pinyin" | "zhuyin" | "off";

type Settings = {
  phonetics: PhoneticMode;
  sound: boolean;
  cyclePhonetics: () => void;
  setPhonetics: (mode: PhoneticMode) => void;
  toggleSound: () => void;
};

const KEY = "lac.settings";
let migrated = false;

function load(): { phonetics: PhoneticMode; sound: boolean } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = { phonetics: "pinyin", sound: true, ...JSON.parse(raw) };
      // "off" hid every reading — only a passed zhuyin test may hide pinyin later.
      if (saved.phonetics === "off") {
        saved.phonetics = "pinyin";
        migrated = true;
      }
      return saved;
    }
  } catch {
    // fall through to defaults
  }
  return { phonetics: "pinyin", sound: true };
}

export const useSettings = create<Settings>((set, get) => ({
  ...load(),
  // Readings never cycle to "off": a character you can't pronounce teaches nothing.
  cyclePhonetics: () => {
    set({ phonetics: get().phonetics === "pinyin" ? "zhuyin" : "pinyin" });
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
}));

function persist() {
  const { phonetics, sound } = useSettings.getState();
  localStorage.setItem(KEY, JSON.stringify({ phonetics, sound }));
}

// Write the migrated value straight back, so a stored "off" doesn't linger.
if (migrated) persist();
