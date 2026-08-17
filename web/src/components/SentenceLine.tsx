// A Chinese sentence with the signature tap-any-token hint popover and
// speaker buttons (normal + slow).
import { useEffect, useState } from "react";
import type { Sentence, Token } from "../../../shared/schemas";
import { playClip, preloadClip } from "../audio";
import { Reading } from "../reading";
import { useSettings } from "../store";

export function SpeakerButton({
  sentence,
  autoplay,
}: {
  sentence: Sentence;
  autoplay?: boolean;
}) {
  useEffect(() => {
    preloadClip(sentence.audio);
    preloadClip(sentence.audioSlow);
    if (autoplay) playClip(sentence.audio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentence.audio]);
  if (!sentence.audio) return null;
  return (
    <span className="inline-flex gap-1.5">
      <button
        aria-label="Play audio"
        onClick={() => playClip(sentence.audio)}
        className="btn3d rounded-xl border-b-blue-900/70 bg-bluesoft px-3 py-2 text-lg leading-none"
      >
        🔊
      </button>
      {sentence.audioSlow && (
        <button
          aria-label="Play slowly"
          onClick={() => playClip(sentence.audioSlow)}
          className="btn3d rounded-xl border-b-blue-900/70 bg-bluesoft px-2.5 py-2 text-sm leading-none"
          title="Slow"
        >
          🐢
        </button>
      )}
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
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
      {showAudio && <SpeakerButton sentence={sentence} autoplay={autoplay} />}
      {sentence.tokens.map((tok, i) => (
        <TokenSpan
          key={i}
          token={tok}
          open={open === i}
          onToggle={() => setOpen(open === i ? null : i)}
          size={size}
          showRuby={phonetics !== "off"}
        />
      ))}
    </div>
  );
}

function TokenSpan({
  token,
  open,
  onToggle,
  size,
  showRuby,
}: {
  token: Token;
  open: boolean;
  onToggle: () => void;
  size: string;
  showRuby: boolean;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const hasHint = Boolean(token.g || token.p || token.z);
  const isHan = /[⺀-鿿豈-﫿]/.test(token.t);
  return (
    <span className="relative inline-flex flex-col items-center">
      {showRuby && isHan && (
        <Reading token={token} mode={phonetics} className="text-xs leading-tight" />
      )}
      <button
        onClick={hasHint ? onToggle : undefined}
        className={`${size} font-semibold ${
          hasHint
            ? "cursor-pointer rounded-md underline decoration-line decoration-dotted underline-offset-6 hover:decoration-ink"
            : "cursor-default"
        }`}
      >
        {token.t}
      </button>
      {open && (
        <div className="absolute top-full z-20 mt-2 w-max max-w-56 rounded-xl border-2 border-line bg-panel2 px-3 py-2 text-center shadow-lg">
          <div className="text-lg font-bold">{token.t}</div>
          <div className="text-sm">
            <Reading token={token} mode="pinyin" />
            {token.z && (
              <>
                {" · "}
                <Reading token={token} mode="zhuyin" />
              </>
            )}
          </div>
          {token.g && <div className="mt-0.5 text-sm text-muted">{token.g}</div>}
        </div>
      )}
    </span>
  );
}
