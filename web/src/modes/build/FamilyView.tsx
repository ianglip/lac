// One family in full: the shared part, then every character that carries it
// with its reading, meaning and other parts. Tap a character to hear it.
import { useEffect, useState } from "react";
import { api } from "../../api";
import { speak } from "../../audio";
import { Reading } from "../../reading";
import { ROLE_COLOR } from "../../roles";
import { useSettings } from "../../store";
import type { FamilyDetail, FamilyRole } from "./types";
import { Dot, Go } from "./ui";

const FIRST = 24;

export function FamilyView({
  role,
  familyKey,
  busy,
  onDrill,
}: {
  role: FamilyRole;
  familyKey: string;
  busy: boolean;
  onDrill: () => void;
}) {
  const phonetics = useSettings((s) => s.phonetics);
  const [detail, setDetail] = useState<FamilyDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setFailed(false);
    api<FamilyDetail>(`/api/build/family?role=${role}&key=${encodeURIComponent(familyKey)}`)
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [role, familyKey]);

  if (failed) return <p className="text-red">Couldn't load this family.</p>;
  if (!detail) return <p className="text-muted">…</p>;
  const sound = role === "phonetic";
  const members = all ? detail.members : detail.members.slice(0, FIRST);
  const drifted = detail.members.some((m) => !m.regular);

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-4 flex items-center gap-4">
        <button
          onClick={() => void speak(undefined, detail.key.t)}
          aria-label={`Hear ${detail.key.t}`}
          className={`text-7xl font-bold leading-none ${sound ? "text-blue" : "text-green"}`}
        >
          {detail.key.t}
        </button>
        <div className="min-w-0">
          <Reading token={detail.key} mode={phonetics} className="text-xl" />
          <div className="text-lg">{detail.key.g}</div>
          <div className="text-sm text-muted">
            {sound ? "gives its sound to" : "gives its meaning to"} {detail.members.length} characters
          </div>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {members.map((m) => (
          <button
            key={m.t.t}
            onClick={() => void speak(undefined, m.t.t)}
            className="flex items-center gap-3 rounded-xl border-2 border-line bg-panel px-3 py-2 text-left"
          >
            <span className="w-11 shrink-0 text-center text-4xl font-semibold leading-none">{m.t.t}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <Reading token={m.t} mode={phonetics} stacked={false} className="text-base" />
                {sound && !m.regular && <span className="rounded bg-panel2 px-1.5 text-[11px] font-bold text-muted">sound drifted</span>}
                <span className="ml-auto">
                  <Dot state={m.state} />
                </span>
              </span>
              <span className="block truncate text-sm">{m.t.g}</span>
              <span className="block truncate text-sm text-muted">
                {m.parts.map((p, i) => (
                  <span key={i}>
                    {i > 0 && " + "}
                    <span className={`text-base ${p.role ? ROLE_COLOR[p.role] : ""}`}>{p.c}</span>
                    {p.c !== detail.key.t && p.g ? ` ${p.g}` : ""}
                  </span>
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
      {detail.members.length > FIRST && (
        <button onClick={() => setAll(!all)} className="mb-4 rounded-xl border-2 border-line px-3 py-2 text-sm font-bold text-muted hover:text-ink">
          {all ? "Show fewer" : `Show all ${detail.members.length}`}
        </button>
      )}
      {sound && drifted && (
        <p className="mb-4 text-xs text-muted">Sound drifted: the part gave the sound when the character was made; the two no longer rhyme.</p>
      )}

      <div className="sticky bottom-0 -mx-5 mt-auto border-t-2 border-line bg-bg px-5 py-3">
        <Go label="Drill this family" hint="Enter" busy={busy} onClick={onDrill} />
      </div>
    </div>
  );
}
