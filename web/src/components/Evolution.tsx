// The evolution strip: a character's attested forms from oldest to newest —
// 甲骨文 → 金文 → 篆書 → 隸書 → today (→ the simplified form, when it differs).
// Forms that are not on record are left out, and the oldest one shown is
// marked, so "no oracle form" is visible rather than silently skipped.
import { useState } from "react";
import { ANCIENT_FORMS, type AncientForm, type Forms } from "../../../shared/schemas";
import { AncientGlyph, FORM_NAME } from "./Glyph";

export function hasAncient(forms: Forms | undefined, form: AncientForm): boolean {
  return (forms?.[form] ?? 0) > 0;
}

/** The oldest form on record, or null when there is none. */
export function earliestForm(forms: Forms | undefined): AncientForm | null {
  return ANCIENT_FORMS.find((f) => hasAncient(forms, f)) ?? null;
}

export function EvolutionStrip({
  c,
  forms,
  simp,
  size = 72,
  only,
}: {
  c: string;
  forms: Forms | undefined;
  simp?: string;
  size?: number;
  /** Limit to these ancient forms (default: all four). */
  only?: readonly AncientForm[];
}) {
  // Which attested variant of each form is showing; tap a form to cycle through its variants.
  const [variant, setVariant] = useState<Partial<Record<AncientForm, number>>>({});
  const shown = (only ?? ANCIENT_FORMS).filter((f) => hasAncient(forms, f));
  const oldest = earliestForm(forms);
  const Arrow = () => <span className="self-center pb-6 text-muted">→</span>;
  return (
    <div className="flex flex-wrap items-end justify-center gap-x-2 gap-y-3">
      {shown.map((f) => {
        const count = forms?.[f] ?? 0;
        const n = (variant[f] ?? 0) % count;
        return (
          <div key={f} className="flex items-end gap-2">
            <button
              type="button"
              disabled={count < 2}
              onClick={() => setVariant((v) => ({ ...v, [f]: n + 1 }))}
              title={count > 1 ? `${count} attested variants — tap for the next` : FORM_NAME[f].en}
              className="flex flex-col items-center rounded-xl px-1 py-1 enabled:hover:bg-white/5"
            >
              <AncientGlyph c={c} form={f} n={n} size={size} />
              <span className={`mt-1 text-xs ${f === oldest ? "text-gold" : "text-muted"}`}>{FORM_NAME[f].zh}</span>
              <span className="text-[10px] leading-tight text-muted">
                {FORM_NAME[f].en}
                {count > 1 ? ` · ${n + 1}/${count}` : ""}
              </span>
            </button>
            <Arrow />
          </div>
        );
      })}
      <div className="flex flex-col items-center px-1 py-1">
        <span className="font-semibold leading-none" style={{ fontSize: size * 0.85, height: size, lineHeight: `${size}px` }}>
          {c}
        </span>
        <span className="mt-1 text-xs text-muted">{FORM_NAME.modern.zh}</span>
        <span className="text-[10px] leading-tight text-muted">Traditional</span>
      </div>
      {simp && simp !== c && (
        <>
          <Arrow />
          <div className="flex flex-col items-center px-1 py-1 opacity-60">
            <span className="font-semibold leading-none" style={{ fontSize: size * 0.85, height: size, lineHeight: `${size}px` }}>
              {simp}
            </span>
            <span className="mt-1 text-xs text-muted">简体</span>
            <span className="text-[10px] leading-tight text-muted">Simplified</span>
          </div>
        </>
      )}
    </div>
  );
}
