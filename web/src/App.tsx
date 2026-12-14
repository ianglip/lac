// App shell: auth gate, screen routing, and the session player, which runs on
// top of whichever screen started it (that screen stays mounted underneath, so
// it keeps its state and gets `onClose` when the session ends).
import { useEffect, useMemo, useState } from "react";
import { api, clearToken, getToken } from "./api";
import { Credits } from "./Credits";
import { HanziView } from "./HanziView";
import { Home } from "./Home";
import { Login } from "./Login";
import { BlitzScreen } from "./modes/blitz";
import { BuildScreen } from "./modes/build";
import { GrammarScreen } from "./modes/grammar";
import { LessonsScreen } from "./modes/lessons";
import { OriginsScreen } from "./modes/origins";
import { RadicalsScreen } from "./modes/radicals";
import { ZhuyinScreen } from "./modes/zhuyin";
import { syncUnlock } from "./modes/zhuyin/api";
import type { Nav, PlayOptions, View } from "./nav";
import { useOverlayDismiss } from "./overlays";
import { Player } from "./session/Player";
import type { Pack } from "../../shared/schemas";
import { WordBankView } from "./WordBankView";

type Phase = "checking" | "login" | "ready";
type Session = { key: number; pack: Pack; opts: PlayOptions };

export function App() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [view, setView] = useState<View>({ name: "home" });
  const [session, setSession] = useState<Session | null>(null);
  useOverlayDismiss(); // click-away / Escape closes the one open word hint

  useEffect(() => {
    // A stored token or the session cookie (PIN login) can both authenticate.
    api("/api/health")
      .then(() => {
        if (getToken()) {
          // refresh the cookie session so <audio> and <img> requests authenticate
          void api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
        }
        setPhase("ready");
        void syncUnlock(); // zhuyin as the main reading, once the sprint is passed (any device)
      })
      .catch(() => {
        clearToken();
        setPhase("login");
      });
  }, []);

  const nav = useMemo<Nav>(
    () => ({
      go: (v) => {
        setView(v);
        window.scrollTo(0, 0);
      },
      home: () => {
        setView({ name: "home" });
        window.scrollTo(0, 0);
      },
      play: (pack, opts = {}) => setSession({ key: Date.now(), pack, opts }),
    }),
    [],
  );

  if (phase === "checking") {
    return <div className="flex min-h-dvh items-center justify-center text-muted">…</div>;
  }
  if (phase === "login") {
    return (
      <Login
        onDone={() => {
          setPhase("ready");
          void syncUnlock();
        }}
      />
    );
  }

  return (
    <>
      {session && (
        <Player
          key={session.key}
          packId={session.opts.packId ?? null}
          pack={session.pack}
          onComplete={session.opts.onComplete}
          onExit={() => {
            const done = session.opts.onClose;
            setSession(null);
            done?.();
          }}
        />
      )}
      {/* Kept mounted (just hidden) during a session so screens keep their state. */}
      <div hidden={session !== null}>
        <ScreenFor view={view} nav={nav} />
      </div>
    </>
  );
}

function ScreenFor({ view, nav }: { view: View; nav: Nav }) {
  switch (view.name) {
    case "home":
      return <Home nav={nav} />;
    case "words":
      return <WordBankView onOpenHanzi={(chars) => nav.go({ name: "hanzi", chars })} onExit={nav.home} />;
    case "hanzi":
      return (
        <HanziView
          key={view.chars ?? ""}
          initial={view.chars}
          onDrill={(packId, pack) => nav.play(pack, { packId })}
          onExit={nav.home}
        />
      );
    case "zhuyin":
      return <ZhuyinScreen nav={nav} />;
    case "radicals":
      return <RadicalsScreen nav={nav} />;
    case "build":
      return <BuildScreen key={view.tab ?? "build"} nav={nav} tab={view.tab} />;
    case "origins":
      return <OriginsScreen key={view.char ?? ""} nav={nav} char={view.char} />;
    case "blitz":
      return <BlitzScreen nav={nav} />;
    case "grammar":
      return <GrammarScreen nav={nav} />;
    case "lessons":
      return <LessonsScreen nav={nav} />;
    case "credits":
      return <Credits onExit={nav.home} />;
  }
}
