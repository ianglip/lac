import { create } from "zustand";

export type PhoneticMode = "pinyin" | "zhuyin" | "off";

type Settings = {
  phonetics: PhoneticMode;
  sound: boolean;
  cyclePhonetics: () => void;
  toggleSound: () => void;
};

const KEY = "lac.settings";

function load(): { phonetics: PhoneticMode; sound: boolean } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { phonetics: "pinyin", sound: true, ...JSON.parse(raw) };
  } catch {
    // fall through to defaults
  }
  return { phonetics: "pinyin", sound: true };
}

export const useSettings = create<Settings>((set, get) => ({
  ...load(),
  cyclePhonetics: () => {
    const order: PhoneticMode[] = ["pinyin", "zhuyin", "off"];
    const next = order[(order.indexOf(get().phonetics) + 1) % order.length]!;
    set({ phonetics: next });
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
