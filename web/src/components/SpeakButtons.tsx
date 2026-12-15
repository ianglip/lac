// The speaker (normal) and turtle (slow) pair. Only the button that started
// what is playing lights up, so it is always clear which one you pressed.
import { useEffect, useId } from "react";
import { useVoice, type Pace } from "../voice";

const SIZES = {
  sm: { normal: "rounded-xl px-3 py-2 text-lg", slow: "rounded-xl px-2.5 py-2 text-sm" },
  md: { normal: "rounded-2xl px-5 py-3 text-2xl", slow: "rounded-2xl px-3 py-3 text-lg" },
  lg: { normal: "rounded-2xl px-6 py-4 text-2xl", slow: "rounded-2xl px-4 py-4 text-lg" },
  labelled: { normal: "rounded-2xl px-5 py-3 text-lg font-bold", slow: "rounded-2xl px-4 py-3" },
} as const;

export function SpeakButtons({
  onPlay,
  size = "sm",
}: {
  onPlay: (pace: Pace) => void;
  size?: keyof typeof SIZES;
}) {
  const id = useId();
  const lit = useVoice((s) => (s.owner === id ? s.playing : null));
  const press = (pace: Pace) => {
    useVoice.setState({ owner: id });
    onPlay(pace);
  };
  const cls = (pace: Pace) =>
    `btn3d border-b-4 border-b-blue-900/70 ${SIZES[size][pace]} ${
      lit === pace ? "bg-blue text-bg ring-2 ring-blue" : "bg-bluesoft"
    }`;
  const labelled = size === "labelled";
  return (
    <span className="inline-flex gap-1.5">
      <button type="button" aria-label="Play audio" onClick={() => press("normal")} className={cls("normal")}>
        {labelled ? "🔊 Play" : "🔊"}
      </button>
      <button type="button" aria-label="Play slowly" title="Slow" onClick={() => press("slow")} className={cls("slow")}>
        {labelled ? "🐢 Slow" : "🐢"}
      </button>
    </span>
  );
}

/** Shown once per visit when this browser cannot speak Chinese. */
export function VoiceNotice() {
  const show = useVoice((s) => s.missing && !s.dismissed);
  // It sits over the top bar, so it gets out of the way by itself.
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => useVoice.setState({ dismissed: true }), 6000);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 flex justify-center p-2">
      <div className="flex max-w-xl items-center gap-3 rounded-2xl border-2 border-line bg-panel px-4 py-2.5 text-sm shadow-lg">
        <span>
          🔇 This browser has no Chinese voice, so the speaker buttons stay silent. Use Chrome, or the app on your
          phone.
        </span>
        <button
          type="button"
          onClick={() => useVoice.setState({ dismissed: true })}
          className="font-bold text-muted hover:text-ink"
          aria-label="Dismiss"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
