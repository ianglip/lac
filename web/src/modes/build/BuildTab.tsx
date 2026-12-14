// Build tab: parts → characters → words. Two "what next" drills (meaning +
// sound characters, characters into words) and the sound / meaning families.
import { useState } from "react";
import { Reading } from "../../reading";
import { useSettings } from "../../store";
import type { FamilyRole, FamilyRow, Overview, Play } from "./types";
import { Bar, Go, MoreButton, NextLine, Step } from "./ui";

const SHOWN = 6;

export function BuildTab({
  data,
  busy,
  play,
  openFamily,
}: {
  data: Overview["build"];
  busy: string | null;
  play: Play;
  openFamily: (role: FamilyRole, key: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Step n={1} title="Meaning + sound" tally={data.compose}>
        <p className="mb-3 text-2xl font-semibold">
          <span className="text-green">女</span>
          <span className="mx-1 text-sm font-bold text-green">meaning</span>
          <span className="text-muted">+</span> <span className="text-blue">馬</span>
          <span className="mx-1 text-sm font-bold text-blue">sound</span>
          <span className="text-muted">=</span> 媽
        </p>
        <NextLine items={data.compose.next} />
        <Go label={`Build ${data.compose.next.length || ""}`} hint="1" busy={busy === "compose"} onClick={() => play("compose")} />
      </Step>

      <Step n={2} title="Sound families">
        <p className="mb-3 text-sm text-muted">One sound part, many characters. Learn the part, read the family.</p>
        <Families rows={data.sound} role="phonetic" open={openFamily} />
      </Step>

      <Step n={3} title="Meaning families">
        <p className="mb-3 text-sm text-muted">One meaning part tells you what a character is about.</p>
        <Families rows={data.meaning} role="semantic" open={openFamily} />
      </Step>

      <Step n={4} title="Characters → words" tally={data.words}>
        <p className="mb-3 text-2xl font-semibold">
          電 <span className="text-muted">+</span> 腦 <span className="text-muted">=</span> 電腦
        </p>
        <NextLine items={data.words.next} />
        <Go label={`Build ${data.words.next.length || ""}`} hint="2" busy={busy === "words"} onClick={() => play("words")} />
      </Step>
    </div>
  );
}

function Families({ rows, role, open }: { rows: FamilyRow[]; role: FamilyRole; open: (role: FamilyRole, key: string) => void }) {
  const phonetics = useSettings((s) => s.phonetics);
  const [all, setAll] = useState(false);
  // Families already started stay on top of the short list, so progress is never hidden.
  const started = rows.filter((r) => r.seen > 0 && r.known < r.total);
  const shown = all ? rows : [...new Set([...started, ...rows])].slice(0, Math.max(SHOWN, Math.min(started.length, SHOWN * 2)));
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map((r) => (
          <button
            key={r.key}
            onClick={() => open(role, r.key)}
            className="btn3d flex items-center gap-3 rounded-xl border-2 border-b-4 border-line bg-panel2 px-3 py-2 text-left"
          >
            <span className={`w-12 shrink-0 text-center text-4xl font-semibold leading-none ${role === "phonetic" ? "text-blue" : "text-green"}`}>
              {r.key}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                {role === "phonetic" ? (
                  <Reading token={{ t: r.key, p: r.p, z: r.z }} mode={phonetics} stacked={false} className="text-sm" />
                ) : (
                  <span className="truncate text-sm text-muted">{r.g}</span>
                )}
                <span className="ml-auto text-xs font-bold tabular-nums text-muted">
                  {r.known}/{r.total}
                </span>
              </span>
              <span className="block truncate text-xl leading-snug">{[...r.members].join(" ")}</span>
              <Bar t={r} />
            </span>
          </button>
        ))}
      </div>
      {rows.length > shown.length || all ? (
        <MoreButton open={all} total={rows.length} noun="families" onClick={() => setAll(!all)} />
      ) : null}
    </>
  );
}
