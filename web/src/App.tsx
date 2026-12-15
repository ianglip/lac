// App shell: auth gate, screen routing, and the session player, which runs on
// top of whichever screen started it (that screen stays mounted underneath, so
// it keeps its state and gets `onClose` when the session ends).
import { useEffect, useMemo, useRef, useState } from "react";
import { loadMe } from "./account";
import { api, getToken } from "./api";
import { ChoosePassword } from "./components/AccountForm";
import { VoiceNotice } from "./components/SpeakButtons";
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

type Phase = "checking" | "login" | "choose-password" | "ready";
type Session = { key: number; pack: Pack; opts: PlayOptions };

export function App() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [view, setView] = useState<View>({ name: "home" });
  const [session, setSession] = useState<Session | null>(null);
  useOverlayDismiss(); // click-away / Escape closes the one open word hint

  async function signedIn() {
    const me = await loadMe();
    if (!me) return setPhase("login");
    if (getToken()) {
      // refresh the cookie session so <audio> and <img> requests authenticate
      void api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
    }
    // The owner's account predates passwords: ask once per visit until one is chosen.
    setPhase(me.owner && !me.hasPassword ? "choose-password" : "ready");
    void syncUnlock(); // zhuyin as the main reading, once the sprint is passed (any device)
  }

  useEffect(() => {
    signedIn().catch(() => setPhase("login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back (the phone's back gesture, the browser's back button) steps back inside
  // the app: out of a lesson, then out of a screen to Home. Each screen and each
  // session is a history entry carrying its depth and the view under it.
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  const sessionDepth = useRef(0);
  useEffect(() => {
    history.replaceState({ d: 0 }, "");
    const onPop = (e: PopStateEvent) => {
      const st = (e.state ?? { d: 0 }) as { d: number; view?: View };
      const open = sessionRef.current;
      if (open && st.d < sessionDepth.current) {
        setSession(null);
        open.opts.onClose?.();
      }
      setView(st.view ?? { name: "home" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const nav = useMemo<Nav>(() => {
    const depth = () => ((history.state as { d?: number } | null)?.d ?? 0);
    const home = () => {
      if (depth() > 0) history.go(-depth());
      else setView({ name: "home" });
      window.scrollTo(0, 0);
    };
    return {
      go: (v) => {
        if (v.name === "home") return home();
        history.pushState({ d: depth() + 1, view: v }, "");
        setView(v);
        window.scrollTo(0, 0);
      },
      home,
      play: (pack, opts = {}) => {
        const st = (history.state ?? { d: 0 }) as { d: number; view?: View };
        sessionDepth.current = st.d + 1;
        history.pushState({ d: st.d + 1, view: st.view, session: true }, "");
        setSession({ key: Date.now(), pack, opts });
      },
    };
  }, []);

  if (phase === "checking") {
    return <div className="flex min-h-dvh items-center justify-center text-muted">…</div>;
  }
  if (phase === "login") {
    return <Login onDone={() => void signedIn()} />;
  }
  if (phase === "choose-password") {
    return <ChoosePassword onDone={() => setPhase("ready")} />;
  }

  return (
    <>
      <VoiceNotice />
      {session && (
        <Player
          key={session.key}
          packId={session.opts.packId ?? null}
          pack={session.pack}
          onComplete={session.opts.onComplete}
          onExit={() => {
            // Leave through history so Back and ✕ stay in step; popstate closes the session.
            if ((history.state as { session?: boolean } | null)?.session) return history.back();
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
