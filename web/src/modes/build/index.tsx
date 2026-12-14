// 拼字 Build + 简→繁 Bridge: one screen, two tabs. Build: how parts make
// characters and characters make words. Bridge: from the simplified he knows
// to the traditional he needs. Every drill is a pack built by /api/build.
import { useCallback, useEffect, useState } from "react";
import type { Pack } from "../../../../shared/schemas";
import { api } from "../../api";
import { Screen, ScreenHeader } from "../../components/ScreenHeader";
import type { ScreenProps } from "../../nav";
import { BridgeTab } from "./BridgeTab";
import { BuildTab } from "./BuildTab";
import { FamilyView } from "./FamilyView";
import type { FamilyRole, Overview, PackKind, Tab } from "./types";

export function BuildScreen({ nav, tab: initialTab = "build" }: ScreenProps & { tab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [family, setFamily] = useState<{ role: FamilyRole; key: string } | null>(null);
  const [playing, setPlaying] = useState(false); // the player is up: this screen's keys stand down

  const refresh = useCallback(() => {
    api<Overview>("/api/build/overview")
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch(() => setError("Couldn't load this mode."));
  }, []);
  useEffect(refresh, [refresh]);

  const play = useCallback(
    async (kind: PackKind, key?: string) => {
      if (busy) return;
      setBusy(kind);
      setError(null);
      try {
        const res = await api<{ empty?: true; pack?: Pack }>("/api/build/pack", {
          method: "POST",
          body: JSON.stringify({ kind, key }),
        });
        if (res.empty || !res.pack) setError("Nothing to drill here yet.");
        else {
          setPlaying(true);
          nav.play(res.pack, {
            onClose: () => {
              setPlaying(false);
              refresh();
            },
          });
        }
      } catch {
        setError("Couldn't build that drill.");
      } finally {
        setBusy(null);
      }
    },
    [busy, nav, refresh],
  );

  // Desktop keys: 1–3 start a tab's drills, Tab-key-free switching with B / J, Enter drills an open family.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (playing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (family) {
        if (e.key === "Enter") void play(family.role === "phonetic" ? "sound" : "meaning", family.key);
        if (e.key === "Escape") setFamily(null);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "b") setTab("build");
      else if (k === "j") setTab("bridge");
      else if (tab === "build" && (k === "1" || k === "2")) void play(k === "1" ? "compose" : "words");
      else if (tab === "bridge" && (k === "1" || k === "2" || k === "3")) void play(k === "1" ? "conv" : k === "2" ? "bwords" : "multi");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [family, tab, play, playing]);

  if (family) {
    return (
      <Screen>
        <ScreenHeader
          title={family.role === "phonetic" ? "Sound family" : "Meaning family"}
          onBack={() => {
            setFamily(null);
            window.scrollTo(0, 0);
          }}
        />
        {error && <p className="mb-3 text-red">{error}</p>}
        <FamilyView
          role={family.role}
          familyKey={family.key}
          busy={busy !== null}
          onDrill={() => void play(family.role === "phonetic" ? "sound" : "meaning", family.key)}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={tab === "build" ? "拼字 Build" : "简→繁 Bridge"} onBack={nav.home} />
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border-2 border-line bg-panel p-1" role="tablist">
        {(["build", "bridge"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-3 py-2 font-extrabold ${tab === t ? "bg-panel2 text-ink" : "text-muted hover:text-ink"}`}
          >
            {t === "build" ? "拼字 Build" : "简→繁 Bridge"}
          </button>
        ))}
      </div>
      {error && <p className="mb-3 text-red">{error}</p>}
      {!data ? (
        <p className="text-muted">{error ? "" : "…"}</p>
      ) : tab === "build" ? (
        <BuildTab
          data={data.build}
          busy={busy}
          play={(k, key) => void play(k, key)}
          openFamily={(role, key) => {
            setFamily({ role, key });
            window.scrollTo(0, 0);
          }}
        />
      ) : (
        <BridgeTab data={data.bridge} busy={busy} play={(k, key) => void play(k, key)} />
      )}
    </Screen>
  );
}
