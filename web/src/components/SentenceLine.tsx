// A Chinese sentence with the signature tap-any-token hint popover (including
// the red skip-word action) and speaker buttons (normal + slow).
import { useEffect, useState } from "react";
import type { Sentence, Token } from "../../../shared/schemas";
import { api } from "../api";
import { preloadClip, speak } from "../audio";
import { usePopoverSlot } from "../overlays";
import { Reading } from "../reading";
import { useSettings } from "../store";
import { ConfirmModal } from "./Modal";

export function SpeakerButton({
  sentence,
  autoplay,
}: {
  sentence: Sentence;
  autoplay?: boolean;
}) {
  // A stored clip when the pack has one, else the device voice — always audible.
  const text = sentence.tokens.map((t) => t.t).join("");
  useEffect(() => {
    preloadClip(sentence.audio);
    preloadClip(sentence.audioSlow);
    if (autoplay) void speak(sentence.audio, text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentence.audio, text]);
  return (
    <span className="inline-flex gap-1.5">
      <button
        aria-label="Play audio"
        onClick={() => void speak(sentence.audio, text)}
        className="btn3d rounded-xl border-b-blue-900/70 bg-bluesoft px-3 py-2 text-lg leading-none"
      >
        🔊
      </button>
      <button
        aria-label="Play slowly"
        onClick={() => void speak(sentence.audioSlow, text, "slow")}
        className="btn3d rounded-xl border-b-blue-900/70 bg-bluesoft px-2.5 py-2 text-sm leading-none"
        title="Slow"
      >
        🐢
      </button>
    </span>
  );
}

export function SentenceLine({
  sentence,
  showAudio = true,
  autoplay = false,
  size = "text-3xl",
}: {
  sentence: Sentence;
  showAudio?: boolean;
  autoplay?: boolean;
  size?: string;
}) {
  const phonetics = useSettings((s) => s.phonetics);

  return (
    <div className="flex flex-wrap items-end gap-x-2 gap-y-3">
      {showAudio && <SpeakerButton sentence={sentence} autoplay={autoplay} />}
      {sentence.tokens.map((tok, i) => (
        <TokenHint key={i} token={tok} size={size} showRuby={phonetics !== "off"} />
      ))}
    </div>
  );
}

/**
 * A tappable Chinese token: ruby reading above, hint popover with skip-word.
 * Only one hint is open anywhere in the app — tapping another word (or
 * anything else, or Escape) closes this one.
 */
export function TokenHint({
  token,
  size = "text-3xl",
  showRuby = true,
}: {
  token: Token;
  size?: string;
  showRuby?: boolean;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const { open, toggle } = usePopoverSlot();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skipState, setSkipState] = useState<"none" | "done" | "untracked">("none");
  const hasHint = Boolean(token.g || token.p || token.z);
  const isHan = /[⺀-鿿豈-﫿]/.test(token.t);

  async function skipWord() {
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; reason?: string }>("/api/words/skip", {
        method: "POST",
        body: JSON.stringify({ trad: token.t }),
      });
      setSkipState(res.ok ? "done" : "untracked");
    } catch {
      setSkipState("untracked");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <span data-popover className="relative inline-flex flex-col items-center">
      {showRuby && isHan && (
        <Reading token={token} mode={phonetics} className="text-xs leading-tight" />
      )}
      <button
        onClick={hasHint ? toggle : undefined}
        className={`${size} font-semibold ${
          hasHint
            ? "cursor-pointer rounded-md underline decoration-line decoration-dotted underline-offset-6 hover:decoration-ink"
            : "cursor-default"
        }`}
      >
        {token.t}
      </button>
      {open && (
        <div className="absolute top-full z-20 mt-2 w-max max-w-60 rounded-xl border-2 border-line bg-panel2 px-3 py-2 text-center shadow-lg">
          <div className="text-lg font-bold">{token.t}</div>
          <div className="text-sm">
            <Reading token={token} mode="pinyin" stacked={false} />
            {token.z && (
              <>
                {" · "}
                <Reading token={token} mode="zhuyin" stacked={false} />
              </>
            )}
          </div>
          {token.g && <div className="mt-0.5 text-sm text-muted">{token.g}</div>}
          {isHan && skipState === "none" && (
            <button
              onClick={() => setConfirming(true)}
              className="mt-2 w-full rounded-lg border-2 border-rededge bg-red px-2 py-1 text-xs font-bold uppercase tracking-wide text-white"
            >
              Skip word
            </button>
          )}
          {skipState === "done" && (
            <div className="mt-2 text-xs font-bold text-red">Skipped — undo in Word bank</div>
          )}
          {skipState === "untracked" && (
            <div className="mt-2 text-xs text-muted">Not a tracked word</div>
          )}
        </div>
      )}
      {confirming && (
        <ConfirmModal
          title={`Skip ${token.t}?`}
          body="It will never be taught or drilled again. You can undo this any time in the Word bank."
          confirmLabel="Skip it"
          busy={busy}
          onConfirm={() => void skipWord()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </span>
  );
}
