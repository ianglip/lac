// Navigation contract between the app shell and every screen. Screens never
// touch each other directly: they ask the shell to go somewhere or to play a
// pack, and the shell brings them back (still mounted) when the session ends.
import type { Pack } from "../../shared/schemas";

export type View =
  | { name: "home" }
  | { name: "words" }
  | { name: "hanzi"; chars?: string }
  | { name: "zhuyin" }
  | { name: "radicals" }
  | { name: "build"; tab?: "build" | "bridge" }
  | { name: "origins"; char?: string }
  | { name: "blitz" }
  | { name: "grammar" }
  | { name: "lessons"; tab?: "path" | "archive" }
  | { name: "credits" };

export type SessionResult = { total: number; correct: number; ms: number };

export type PlayOptions = {
  /** Stored pack id, for attempts and kit audio. Omit for drill packs built on demand. */
  packId?: number | null;
  /** Called when the last exercise is finished. */
  onComplete?: (result: SessionResult) => void;
  /** Called when the player closes, finished or not — refresh your screen here. */
  onClose?: () => void;
};

export type Nav = {
  go: (view: View) => void;
  home: () => void;
  /** Run a pack in the session player on top of the current screen. */
  play: (pack: Pack, opts?: PlayOptions) => void;
};

export type ScreenProps = { nav: Nav };
