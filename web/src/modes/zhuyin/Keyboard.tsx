// The Taiwan 大千 keyboard, on screen and under the fingers, plus the row of
// syllable slots that shows what has been typed. Used by the `zhuyin_type`
// exercise and by the sprint.
//
// The board is drawn as a straight grid on purpose: every column of the 大千
// layout is one teaching group read top to bottom (ㄅㄆㄇㄈ, ㄉㄊㄋㄌ, …), with
// the four tone marks in the top row and first tone on the space bar.
import { useEffect, useRef, useState } from "react";
import {
  draftEmpty,
  draftText,
  parseZhuyinSyllable,
  ZHUYIN_KEY_ROWS,
  zhuyinForKey,
  zhuyinSymbol,
  type SyllableCheck,
  type ZhuyinBuffer,
} from "../../../../shared/zhuyin";

/** The US-QWERTY key a physical key stands for, by position — so it works
 *  whatever layout or input method the computer is set to. */
function keyOfEvent(e: KeyboardEvent): string | null {
  const c = e.code;
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
  const named: Record<string, string> = { Minus: "-", Semicolon: ";", Comma: ",", Period: ".", Slash: "/", Space: " " };
  if (c in named) return named[c]!;
  if (c) return null;
  return e.key.length === 1 ? e.key.toLowerCase() : null; // no code: a virtual keyboard
}

const TONE_NAME: Record<string, string> = { ˊ: "2nd", ˇ: "3rd", ˋ: "4th", "˙": "light" };

export function ZhuyinKeyboard({
  onInput,
  onBackspace,
  disabled = false,
  spaceTypes = true,
  physical = true,
  highlight,
}: {
  /** A symbol, a tone mark, or " " for first tone. */
  onInput: (input: string) => void;
  onBackspace: () => void;
  disabled?: boolean;
  /** Whether the space bar types first tone right now. When false a physical
   *  space is left alone, so the session player can take it as "check". */
  spaceTypes?: boolean;
  /** Listen to the physical keyboard too. Off for a board that is only there to be looked at. */
  physical?: boolean;
  /** Symbols and tone marks to pick out (the keys of the right answer). */
  highlight?: string[];
}) {
  const [flash, setFlash] = useState<string | null>(null);
  const lastPointer = useRef(0);
  const live = useRef({ onInput, onBackspace, disabled, spaceTypes });
  live.current = { onInput, onBackspace, disabled, spaceTypes };

  // Physical keys. Capture phase, and the event stops here: the digits, the
  // space bar and R mean something else to the session player.
  useEffect(() => {
    if (!physical) return;
    function onKey(e: KeyboardEvent) {
      const now = live.current;
      if (now.disabled || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      let hit: string | null = null;
      if (e.code === "Backspace" || e.key === "Backspace") {
        now.onBackspace();
        hit = "⌫";
      } else {
        const key = keyOfEvent(e);
        if (key === " ") {
          if (!now.spaceTypes) return;
          now.onInput(" ");
          hit = " ";
        } else if (key !== null && zhuyinForKey(key)) {
          now.onInput(zhuyinForKey(key)!);
          hit = key;
        }
      }
      if (hit === null) return;
      e.preventDefault();
      e.stopPropagation();
      setFlash(hit);
      window.setTimeout(() => setFlash((f) => (f === hit ? null : f)), 120);
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [physical]);

  // Act on touch-down, not on release: typing has to feel instant. The click
  // handler only serves a press that arrived without a pointer.
  const press = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      lastPointer.current = Date.now();
      if (!disabled) fn();
    },
    onClick: () => {
      if (!disabled && Date.now() - lastPointer.current > 500) fn();
    },
  });

  const lit = new Set(highlight ?? []);
  const base =
    "relative flex h-11 select-none items-center justify-center rounded-lg border border-b-[3px] text-[1.35rem] font-semibold leading-none active:translate-y-px active:border-b sm:h-12 sm:text-2xl";

  return (
    <div
      className={`-mx-3 touch-manipulation sm:mx-0 ${disabled ? "opacity-60" : ""}`}
      role="group"
      aria-label="Zhuyin keyboard"
    >
      <div className="grid grid-cols-11 gap-1">
        {ZHUYIN_KEY_ROWS.flatMap((row, r) =>
          row.map((key, col) => {
            const out = zhuyinForKey(key)!;
            const kind = zhuyinSymbol(out)?.kind;
            const tone = !kind;
            const color = lit.has(out)
              ? "border-gold bg-gold/25 text-ink"
              : flash === key
                ? "border-blue bg-bluesoft"
                : tone
                  ? "border-line bg-bg text-gold"
                  : kind === "medial"
                    ? "border-blue/40 bg-bluesoft"
                    : kind === "final"
                      ? "border-line bg-panel2"
                      : "border-line bg-panel";
            return (
              <button
                key={key}
                type="button"
                tabIndex={-1}
                disabled={disabled}
                aria-label={tone ? (out === "˙" ? "neutral tone" : `${TONE_NAME[out]} tone`) : `${out} ${zhuyinSymbol(out)!.pinyin}`}
                data-zkey={out}
                style={{ gridRow: r + 1, gridColumn: col + 1 }}
                className={`${base} ${color}`}
                {...press(() => onInput(out))}
              >
                {tone ? (
                  // Tone marks are tiny glyphs that ride high: enlarge them and name the tone underneath.
                  <span className="flex flex-col items-center">
                    <span className="h-4 text-[2rem] leading-[1.1]">{out}</span>
                    <span className="text-[0.6rem] font-bold leading-none text-muted">{TONE_NAME[out]}</span>
                  </span>
                ) : (
                  out
                )}
                <span className="pointer-events-none absolute left-1 top-0.5 hidden text-[0.6rem] font-normal uppercase text-muted sm:block">
                  {key}
                </span>
              </button>
            );
          }),
        )}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Backspace"
          style={{ gridRow: "2 / span 3", gridColumn: 11 }}
          className={`${base} h-auto text-base sm:h-auto sm:text-lg ${flash === "⌫" ? "border-blue bg-bluesoft" : "border-line bg-bg"} text-muted`}
          {...press(onBackspace)}
        >
          ⌫
        </button>
      </div>
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="First tone"
        data-zkey=" "
        className={`${base} mt-1 w-full gap-2 text-sm sm:text-sm ${
          lit.has("") ? "border-gold bg-gold/25" : flash === " " ? "border-blue bg-bluesoft" : "border-line bg-bg"
        } text-gold`}
        {...press(() => onInput(" "))}
      >
        1st tone <span className="font-normal text-muted">— no mark · space</span>
      </button>
    </div>
  );
}

const toneVar = (syl: string): string => `var(--tone-${parseZhuyinSyllable(syl)?.tone ?? 5})`;

/**
 * One box per syllable of the answer: what has been typed so far, and once
 * checked, which syllables were right — with the right spelling under a wrong
 * one and a word on what was off (the symbols, the tone, or both).
 */
export function ZhuyinSlots({
  count,
  buffer,
  heads,
  result,
}: {
  count: number;
  buffer: ZhuyinBuffer;
  /** A character to show above each slot (the word being spelled). */
  heads?: string[];
  /** Per-syllable verdicts, once checked. */
  result?: SyllableCheck[] | null;
}) {
  const open = buffer.done.length; // index of the syllable being written
  const boxes = Math.max(count, result?.length ?? 0);
  return (
    <div className="flex flex-wrap items-start gap-2">
      {Array.from({ length: boxes }, (_, i) => {
        const r = result?.[i];
        const typed = buffer.done[i] ?? (i === open && !draftEmpty(buffer.cur) ? draftText(buffer.cur) : "");
        const writing = !result && i === open;
        const border = r ? (r.ok ? "border-green bg-greensoft" : "border-red bg-redsoft") : writing ? "border-blue bg-bluesoft" : "border-line bg-panel";
        const off = r && !r.ok ? (r.given === null ? "missing" : r.expected === null ? "extra" : r.bodyOk ? "tone" : r.toneOk ? "symbols" : "symbols + tone") : null;
        return (
          <div key={i} className="flex min-w-[4.5rem] flex-col items-center gap-1">
            {heads?.[i] && <div className="text-5xl font-bold leading-tight">{heads[i]}</div>}
            <div
              data-slot={i}
              className={`flex h-12 w-full items-center justify-center rounded-xl border-2 px-2 text-2xl font-semibold ${border}`}
            >
              {typed ? (
                <span style={{ color: buffer.done[i] ? toneVar(buffer.done[i]!) : undefined }}>{typed}</span>
              ) : (
                <span className="text-line">{writing ? "▏" : "·"}</span>
              )}
            </div>
            {r && !r.ok && (
              <div className="rise text-center leading-tight">
                {r.expected && (
                  <div className="text-xl font-semibold" style={{ color: toneVar(r.expected) }}>
                    {r.expected}
                  </div>
                )}
                <div className="text-xs text-muted">{off}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
