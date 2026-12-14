// What a step teaches, shown before its drill: a group's symbols beside the
// pinyin they stand for, the tone marks, the spelling rules. One dense panel
// per step — everything on it can be tapped to hear it.
import type { ReactNode } from "react";
import { anyPinyinToZhuyin } from "../../../../shared/pinyin";
import { parseZhuyinSyllable, pinyinLabel, symbolsInGroup, type ZhuyinSymbol } from "../../../../shared/zhuyin";
import { speak } from "../../audio";
import type { SymbolState, ZhuyinState } from "./api";

const toneVar = (syl: string): string => `var(--tone-${parseZhuyinSyllable(syl)?.tone ?? 5})`;

/** Zhuyin with tone colours; `mark` picks out one symbol in gold. */
export function Zhuyin({ text, mark, className = "" }: { text: string; mark?: string; className?: string }) {
  return (
    <span className={className}>
      {text.split(" ").map((syl, i) => (
        <span key={i} style={{ color: toneVar(syl) }}>
          {i > 0 && " "}
          {[...syl].map((ch, j) =>
            ch === mark ? (
              <span key={j} className="rounded bg-gold/20 px-0.5 text-gold">
                {ch}
              </span>
            ) : (
              ch
            ),
          )}
        </span>
      ))}
    </span>
  );
}

const STATE_DOT = ["bg-line", "bg-gold", "bg-green", "bg-gold"]; // new · learning · known · relearning

export function Pips({ symbols }: { symbols: SymbolState[] }) {
  return (
    <span className="inline-flex gap-1" aria-label={`${symbols.filter((s) => s.state === 2).length} of ${symbols.length} known`}>
      {symbols.map((s) => (
        <span key={s.s} className={`h-2 w-2 rounded-full ${s.seen ? (STATE_DOT[s.state] ?? "bg-gold") : "bg-line"}`} />
      ))}
    </span>
  );
}

function SymbolCard({ z, state }: { z: ZhuyinSymbol; state?: SymbolState }) {
  const label = pinyinLabel(z);
  const zy = anyPinyinToZhuyin(z.example.p);
  return (
    <button
      onClick={() => void speak(undefined, z.example.t)}
      className="btn3d flex flex-col rounded-2xl border-2 border-b-4 border-line bg-panel px-3 py-2.5 text-left"
    >
      <span className="flex items-baseline gap-2">
        <span className="text-5xl font-bold leading-none">{z.s}</span>
        <span className="text-2xl font-extrabold text-gold">{label.text}</span>
        {state?.seen && (
          <span className={`ml-auto h-2.5 w-2.5 self-start rounded-full ${STATE_DOT[state.state] ?? "bg-gold"}`} />
        )}
      </span>
      {label.sub && <span className="text-xs text-muted">{label.sub}</span>}
      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-sm">
        <span className="text-lg font-semibold">{z.example.t}</span>
        {zy && <Zhuyin text={zy} mark={z.s} className="font-semibold" />}
        <span className="text-muted">
          {z.example.p} · {z.example.g}
        </span>
      </span>
      {z.note && <span className="mt-1 text-xs leading-snug text-gold">{z.note}</span>}
    </button>
  );
}

export function GroupTeach({ group, state }: { group: number; state: ZhuyinState }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {symbolsInGroup(group).map((z) => (
        <SymbolCard key={z.s} z={z} state={state.symbols.find((s) => s.s === z.s)} />
      ))}
    </div>
  );
}

function Row({ children, say }: { children: ReactNode; say?: string }) {
  return (
    <button
      onClick={() => say && void speak(undefined, say)}
      disabled={!say}
      className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-xl border-2 border-line bg-panel px-3 py-2 text-left disabled:opacity-100"
    >
      {children}
    </button>
  );
}

export function ToneTeach({ state }: { state: ZhuyinState }) {
  return (
    <div className="flex flex-col gap-1.5">
      {state.tones.map((t) => (
        <Row key={t.tone} say={t.example?.t}>
          <span className="h-6 w-7 text-center text-[2.6rem] font-bold leading-[1.15]" style={{ color: `var(--tone-${t.tone})` }}>
            {t.mark}
          </span>
          <span className="w-16 text-sm font-bold" style={{ color: `var(--tone-${t.tone})` }}>
            {t.tone === 5 ? "neutral" : ["1st", "2nd", "3rd", "4th"][t.tone - 1]}
          </span>
          {t.example && (
            <>
              <span className="text-xl font-semibold">{t.example.t}</span>
              <Zhuyin text={t.example.z} className="text-lg font-semibold" />
              <span className="text-sm text-muted">{t.example.p}</span>
            </>
          )}
          <span className="ml-auto text-xs text-muted">
            {t.tone === 1 ? "no mark · space bar" : t.tone === 5 ? `dot in front · key ${t.key}` : `key ${t.key}`}
          </span>
        </Row>
      ))}
      <p className="mt-1 text-xs text-muted">
        ˊ ˇ ˋ look like pinyin's marks and sit after the syllable. Two things differ: first tone has no mark, and the
        neutral dot is written in front.
      </p>
    </div>
  );
}

export function RuleTeach({ state }: { state: ZhuyinState }) {
  return (
    <div className="flex flex-col gap-2">
      {state.rules.map((r) => (
        <div key={r.id} className="rounded-xl border-2 border-line bg-panel px-3 py-2">
          <div className="font-bold">{r.title}</div>
          <div className="text-sm text-muted">{r.text}</div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {r.examples.map((e) => (
              <button key={e.t} onClick={() => void speak(undefined, e.t)} className="inline-flex items-baseline gap-1.5">
                <span className="text-lg font-semibold">{e.t}</span>
                <Zhuyin text={e.z} className="font-semibold" />
                <span className="text-sm text-muted">{e.p}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
