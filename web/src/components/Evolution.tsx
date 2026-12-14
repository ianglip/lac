// The evolution strip: a character's attested forms from oldest to newest —
// 甲骨文 → 金文 → 篆書 → 隸書 → today (→ the simplified form, when it differs).
// Forms that are not on record are left out, and the oldest one shown is
// marked, so "no oracle form" is visible rather than silently skipped.
// The strip always fits its container: cells shrink from `size` on a narrow
// screen instead of wrapping.
import { useLayoutEffect, useRef, useState } from "react";
import { ANCIENT_FORMS, type AncientForm, type Forms } from "../../../shared/schemas";
import { AncientGlyph, FORM_NAME } from "./Glyph";

export function hasAncient(forms: Forms | undefined, form: AncientForm): boolean {
  return (forms?.[form] ?? 0) > 0;
}

/** The oldest form on record, or null when there is none. */
export function earliestForm(forms: Forms | undefined): AncientForm | null {
  return ANCIENT_FORMS.find((f) => hasAncient(forms, f)) ?? null;
}

/** What to say when the oldest form on record is not an oracle-bone one. Null when it is. */
export function oldestNote(forms: Forms | undefined): string | null {
  const oldest = earliestForm(forms);
  if (oldest === "oracle") return null;
  if (!oldest) return "No ancient form on record.";
  const name = FORM_NAME[oldest];
  return `No oracle-bone form on record. Oldest: ${name.zh} ${name.en.toLowerCase()}, ${name.era}.`;
}

const ARROW = 14; // px, the → between two cells
const MIN_CELL = 34;

export function EvolutionStrip({
  c,
  forms,
  simp,
  size = 72,
  only,
  note = false,
  onPick,
}: {
  c: string;
  forms: Forms | undefined;
  simp?: string;
  /** Largest cell size in px; cells shrink to fit the container. */
  size?: number;
  /** Limit to these ancient forms (default: all four). */
  only?: readonly AncientForm[];
  /** Say so underneath when there is no oracle-bone form. */
  note?: boolean;
  /** Tapping a form calls this instead of cycling through its variants. */
  onPick?: (form: AncientForm, n: number) => void;
}) {
  // Which attested variant of each form is showing; tap a form to cycle through its variants.
  const [variant, setVariant] = useState<Partial<Record<AncientForm, number>>>({});
  const shown = (only ?? ANCIENT_FORMS).filter((f) => hasAncient(forms, f));
  const oldest = earliestForm(forms);
  const withSimp = !!simp && simp !== c;
  const cells = shown.length + 1 + (withSimp ? 1 : 0);

  const box = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(size);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      if (w > 0) setCell(Math.max(MIN_CELL, Math.min(size, Math.floor((w - (cells - 1) * ARROW) / cells))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [size, cells]);

  const small = cell < 56;
  const Arrow = () => (
    <span className="shrink-0 text-center text-muted" style={{ width: ARROW, lineHeight: `${cell}px` }} aria-hidden>
      →
    </span>
  );
  const Label = ({ zh, en, gold = false }: { zh: string; en: string; gold?: boolean }) => (
    <>
      <span className={`mt-1 whitespace-nowrap leading-tight ${small ? "text-[11px]" : "text-xs"} ${gold ? "font-bold text-gold" : "text-muted"}`}>
        {zh}
      </span>
      <span className="whitespace-nowrap text-[10px] leading-tight text-muted">{en}</span>
    </>
  );
  const Modern = ({ ch, zh, en, dim = false }: { ch: string; zh: string; en: string; dim?: boolean }) => (
    <div className={`flex flex-col items-center ${dim ? "opacity-60" : ""}`} style={{ width: cell }}>
      <span className="font-semibold" style={{ fontSize: cell * 0.82, height: cell, lineHeight: `${cell}px` }}>
        {ch}
      </span>
      <Label zh={zh} en={en} />
    </div>
  );

  return (
    <div ref={box} className="w-full">
      <div className="flex items-start justify-center">
        {shown.map((f) => {
          const count = forms?.[f] ?? 0;
          const n = (variant[f] ?? 0) % count;
          const en = small ? FORM_NAME[f].en.split(" ")[0]! : FORM_NAME[f].en;
          return (
            <div key={f} className="flex items-start">
              <button
                type="button"
                disabled={!onPick && count < 2}
                onClick={() => (onPick ? onPick(f, n) : setVariant((v) => ({ ...v, [f]: n + 1 })))}
                title={
                  onPick
                    ? `${FORM_NAME[f].en} — ${FORM_NAME[f].era}`
                    : count > 1
                      ? `${count} attested variants — tap for the next`
                      : `${FORM_NAME[f].en} — ${FORM_NAME[f].era}`
                }
                className="flex flex-col items-center rounded-lg enabled:hover:bg-white/5"
                style={{ width: cell }}
              >
                <AncientGlyph c={c} form={f} n={n} size={cell} />
                <Label zh={FORM_NAME[f].zh} en={count > 1 && !onPick ? `${en} ${n + 1}/${count}` : en} gold={f === oldest} />
              </button>
              <Arrow />
            </div>
          );
        })}
        <Modern ch={c} zh={FORM_NAME.modern.zh} en={small ? "Today" : "Traditional"} />
        {withSimp && (
          <>
            <Arrow />
            <Modern ch={simp} zh="简体" en={small ? "Simpl." : "Simplified"} dim />
          </>
        )}
      </div>
      {note && oldestNote(forms) && <p className="mt-2 text-center text-xs text-muted">{oldestNote(forms)}</p>}
    </div>
  );
}
