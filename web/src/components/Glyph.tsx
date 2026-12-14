// A glyph shown large: a modern character, or one attested ancient form of it
// (oracle bone / bronze / seal) served by /api/glyph and cached in R2.
import { useEffect, useRef, useState } from "react";
import type { Glyph } from "../../../shared/schemas";

export const FORM_NAME: Record<Glyph["form"], { zh: string; en: string; era: string }> = {
  oracle: { zh: "甲骨文", en: "Oracle bone", era: "c. 1250–1000 BC" },
  bronze: { zh: "金文", en: "Bronze", era: "c. 1000–250 BC" },
  seal: { zh: "篆書", en: "Seal", era: "c. 220 BC" },
  clerical: { zh: "隸書", en: "Clerical", era: "c. 200 BC–200 AD" },
  modern: { zh: "楷書", en: "Modern", era: "today" },
};

export const glyphUrl = (c: string, form: Exclude<Glyph["form"], "modern">, n = 0): string =>
  `/api/glyph/${encodeURIComponent(c)}/${form}/${n}`;

/** An ancient form image. Source images are dark ink on a light or clear
 *  ground; `.glyph-ancient` (styles.css) flips them for the dark theme. */
export function AncientGlyph({
  c,
  form,
  n = 0,
  size = 96,
  className = "",
}: {
  c: string;
  form: Exclude<Glyph["form"], "modern">;
  n?: number;
  size?: number;
  className?: string;
}) {
  const [missing, setMissing] = useState(false);
  useEffect(() => setMissing(false), [c, form, n]);
  if (missing) {
    return (
      <span
        className={`inline-flex items-center justify-center text-muted ${className}`}
        style={{ width: size, height: size }}
        title={`No ${FORM_NAME[form].en.toLowerCase()} form on record`}
      >
        —
      </span>
    );
  }
  return (
    <img
      src={glyphUrl(c, form, n)}
      alt={`${c} — ${FORM_NAME[form].en} script`}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setMissing(true)}
      className={`glyph-ancient inline-block object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/** A modern character drawn from stroke data with its radical strokes picked
 *  out in gold — how a radical looks inside a character. Falls back to plain
 *  text when there is no stroke data. */
export function RadicalChar({ c, size = 96 }: { c: string; size?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [plain, setPlain] = useState(false);
  useEffect(() => {
    let alive = true;
    setPlain(false);
    void (async () => {
      const el = box.current;
      if (!el) return;
      try {
        const res = await fetch(`/api/hanzi/${encodeURIComponent(c)}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        const HanziWriter = (await import("hanzi-writer")).default;
        if (!alive) return;
        el.innerHTML = "";
        HanziWriter.create(el, c, {
          width: size,
          height: size,
          padding: Math.round(size * 0.04),
          showCharacter: true,
          showOutline: false,
          strokeColor: "#f2f7f5",
          radicalColor: "#f5b52e",
          charDataLoader: ((_: string, onLoad: (d: unknown) => void) => onLoad(data)) as never,
        });
      } catch {
        if (alive) setPlain(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [c, size]);
  if (plain) {
    return (
      <span className="inline-block font-semibold leading-none" style={{ fontSize: size * 0.85 }}>
        {c}
      </span>
    );
  }
  return <div ref={box} className="inline-block" style={{ width: size, height: size }} />;
}

/** Render any Glyph. */
export function GlyphView({
  glyph,
  size = 96,
  highlight = false,
}: {
  glyph: Glyph;
  size?: number;
  highlight?: boolean;
}) {
  if (glyph.form !== "modern") {
    return <AncientGlyph c={glyph.c} form={glyph.form} n={glyph.n} size={size} />;
  }
  if (highlight && [...glyph.c].length === 1) return <RadicalChar c={glyph.c} size={size} />;
  return (
    <span className="inline-block font-semibold leading-none" style={{ fontSize: size * 0.85 }}>
      {glyph.c}
    </span>
  );
}
