// Home: the speedrun dashboard. Progress strip on top, then Blitz and Review,
// the Foundations modes, lessons and grammar, and the tools.
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { MILESTONES } from "../../shared/milestones";
import type { Pack } from "../../shared/schemas";
import { api } from "./api";
import { SettingsModal } from "./components/SettingsModal";
import { Flame, Lantern } from "./fx/Lantern";
import { Tick } from "./fx/motion";
import { loadKit, prefetchKit } from "./kit";
import type { ScreenProps, View } from "./nav";
import { useProgress } from "./progress";
import { phoneticsLabel, useSettings } from "./store";

type Stat = { label: string; kind: string; total?: number };
const STATS: Stat[] = [
  { label: "ㄅㄆㄇ", kind: "zhuyin", total: 37 },
  { label: "部首", kind: "radical", total: 214 },
  { label: "字", kind: "char" },
  { label: "詞", kind: "word" },
  { label: "文法", kind: "pattern" },
];

export function Home({ nav }: ScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [hops, setHops] = useState(0); // taps on the lantern
  const [sounds, setSounds] = useState<{ id: number; title: string; rev: string } | null>(null);
  const { progress, refresh } = useProgress();
  const { phonetics, cyclePhonetics } = useSettings();

  useEffect(() => {
    api<{ empty?: true; id: number; title: string; rev: string }>("/api/sounds")
      .then((r) => {
        if (r.empty) return;
        setSounds(r);
        prefetchKit(r.id, r.rev);
      })
      .catch(() => {});
  }, []);

  async function startReview() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ empty?: true; id?: number; data?: Pack }>("/api/review/start", {
        method: "POST",
        body: "{}",
      });
      if (res.empty || !res.id || !res.data) {
        setError("Nothing to review yet.");
        return;
      }
      nav.play(res.data, { packId: res.id, onClose: refresh });
    } catch {
      setError("Couldn't build a review session.");
    } finally {
      setBusy(false);
    }
  }

  async function startSounds() {
    if (!sounds) return;
    setBusy(true);
    setError(null);
    try {
      nav.play(await loadKit(sounds.id, sounds.rev), { packId: sounds.id, onClose: refresh });
    } catch {
      setError("Couldn't load that lesson.");
    } finally {
      setBusy(false);
    }
  }

  const known = (kind: string) => progress?.known[kind] ?? 0;
  const next = MILESTONES.find((m) => !progress?.milestones.some((r) => r.key === m.key) && known(m.kind) < m.n);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <h1 className="text-3xl font-extrabold tracking-tight text-green">lac</h1>
          <button onClick={() => setHops((h) => h + 1)} aria-label="The lantern" className="-my-2 cursor-pointer">
            <Lantern key={hops} mood={hops > 0 ? "cheer" : "idle"} size={46} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          {progress && progress.streak > 0 && (
            <span
              className="flex items-center gap-1.5 rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold"
              title={progress.today.cards > 0 ? "Day streak" : "Day streak — nothing done yet today"}
            >
              <Flame size={17} lit={progress.today.cards > 0} />
              <Tick value={progress.streak} />
            </span>
          )}
          <button
            onClick={cyclePhonetics}
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm font-bold"
            title="Readings: pinyin, zhuyin with pinyin underneath, or zhuyin alone once unlocked"
          >
            {phoneticsLabel(phonetics)}
          </button>
          <button
            onClick={() => setSettings(true)}
            aria-label="Settings"
            className="rounded-xl border-2 border-line bg-panel px-3 py-1.5 text-sm"
          >
            ⚙
          </button>
        </div>
      </header>

      {/* splits strip */}
      <div className="mb-2 grid grid-cols-5 gap-2">
        {STATS.map((s) => (
          <div key={s.kind} className="rounded-xl border-2 border-line bg-panel px-2 py-2 text-center">
            <div className="text-xl font-extrabold leading-tight">
              {progress ? <Tick value={known(s.kind)} /> : "…"}
              {s.total && <span className="text-xs font-semibold text-muted">/{s.total}</span>}
            </div>
            <div className="text-xs text-muted">{s.label}</div>
          </div>
        ))}
      </div>
      <p className="mb-6 text-xs text-muted">
        {next
          ? `Next split: ${next.label} (${known(next.kind)}/${next.n})`
          : progress
            ? "Every split reached."
            : " "}
        {progress && progress.today.cards > 0 ? ` · today ${progress.today.cards} cards, ${progress.today.xp} XP` : ""}
      </p>

      <div className="flex flex-col gap-4">
        <button
          onClick={() => nav.go({ name: "blitz" })}
          className="btn3d rounded-2xl border-b-4 border-b-amber-700 bg-gold px-6 py-5 text-left text-bg"
        >
          <div className="text-2xl font-extrabold">⚡ Blitz</div>
          <div className="text-sm font-semibold opacity-80">Vocabulary speedrun — timed rounds, combos, new words every run</div>
        </button>

        <button
          onClick={() => void startReview()}
          disabled={busy || !progress || progress.due === 0}
          className="btn3d rounded-2xl border-b-4 border-greenedge bg-green px-6 py-4 text-left text-bg disabled:border-line disabled:bg-panel disabled:text-muted"
        >
          <div className="text-xl font-extrabold">Review</div>
          <div className="text-sm font-semibold opacity-80">
            {!progress ? "…" : progress.due > 0 ? `${progress.due} due` : "All caught up"}
          </div>
        </button>
      </div>
      {error && <p className="mt-3 text-red">{error}</p>}

      <Section title="Foundations">
        <Tile onClick={() => nav.go({ name: "zhuyin" })} title="ㄅㄆㄇ Zhuyin" sub="37 symbols · read · type" />
        <Tile onClick={() => nav.go({ name: "radicals" })} title="部首 Radicals" sub="What they mean, how they look" />
        <Tile onClick={() => nav.go({ name: "origins" })} title="甲骨文 Origins" sub="Characters beside their oracle-bone forms" />
        <Tile onClick={() => nav.go({ name: "build" })} title="拼字 Build" sub="Components → characters → words" />
        <Tile
          onClick={() => nav.go({ name: "build", tab: "bridge" })}
          title="简→繁 Bridge"
          sub="From the simplified you know"
        />
        {sounds && <Tile onClick={() => void startSounds()} title="🔊 Tones" sub="The four tones, start to finish" />}
      </Section>

      <Section title="Learn">
        <Tile onClick={() => nav.go({ name: "lessons" })} title="Lessons" sub="The authored path · archive" />
        <Tile onClick={() => nav.go({ name: "grammar" })} title="文法 Grammar gaps" sub="Find and fill what's missing" />
      </Section>

      <Section title="Tools">
        <Tile onClick={() => nav.go({ name: "words" })} title="📚 Word bank" sub="Search · skip · review state" />
        <Tile onClick={() => nav.go({ name: "hanzi" })} title="✍️ Hanzi" sub="Stroke guide · writing drills" />
        <Tile onClick={() => nav.go({ name: "credits" })} title="Credits" sub="Open data this is built from" />
      </Section>

      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">{title}</h2>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </section>
  );
}

function Tile({ title, sub, onClick }: { title: string; sub: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="btn3d rounded-2xl border-2 border-b-4 border-line bg-panel px-4 py-4 text-left"
    >
      <div className="font-extrabold">{title}</div>
      <div className="text-xs text-muted">{sub}</div>
    </button>
  );
}

export type { View };
