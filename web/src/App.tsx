import { useEffect, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api, clearToken, getToken, setToken } from "./api";
import { CourseView } from "./CourseView";
import { HanziView } from "./HanziView";
import { Home } from "./Home";
import { Player } from "./session/Player";
import { TopicView } from "./TopicView";
import { WordBankView } from "./WordBankView";

type Phase = "checking" | "login" | "ready";
type CourseRef = { unit: number; lesson: number };
type View =
  | { name: "home" }
  | { name: "topic" }
  | { name: "course" }
  | { name: "words" }
  | { name: "hanzi"; chars?: string }
  | { name: "lesson"; packId: number; pack: Pack; courseRef?: CourseRef };

export function App() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [view, setView] = useState<View>({ name: "home" });

  useEffect(() => {
    if (!getToken()) {
      setPhase("login");
      return;
    }
    api("/api/health")
      .then(() => {
        // refresh the cookie session so <audio> requests authenticate
        void api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
        setPhase("ready");
      })
      .catch(() => {
        clearToken();
        setPhase("login");
      });
  }, []);

  if (phase === "checking") {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">…</div>
    );
  }
  if (phase === "login") return <Login onDone={() => setPhase("ready")} />;
  if (view.name === "lesson") {
    const ref = view.courseRef;
    return (
      <Player
        packId={view.packId}
        pack={view.pack}
        onExit={() => setView(ref ? { name: "course" } : { name: "home" })}
        onComplete={
          ref
            ? () =>
                void api("/api/course/advance", {
                  method: "POST",
                  body: JSON.stringify(ref),
                }).catch(() => {})
            : undefined
        }
      />
    );
  }
  if (view.name === "topic") {
    return (
      <TopicView
        onStart={(packId, pack) => setView({ name: "lesson", packId, pack })}
        onExit={() => setView({ name: "home" })}
      />
    );
  }
  if (view.name === "course") {
    return (
      <CourseView
        onStart={(packId, pack, courseRef) => setView({ name: "lesson", packId, pack, courseRef })}
        onExit={() => setView({ name: "home" })}
      />
    );
  }
  if (view.name === "words") {
    return (
      <WordBankView
        onOpenHanzi={(chars) => setView({ name: "hanzi", chars })}
        onExit={() => setView({ name: "home" })}
      />
    );
  }
  if (view.name === "hanzi") {
    return (
      <HanziView
        initial={view.chars}
        onDrill={(packId, pack) => setView({ name: "lesson", packId, pack })}
        onExit={() => setView({ name: "home" })}
      />
    );
  }
  return (
    <Home
      onStartPack={(packId, pack) => setView({ name: "lesson", packId, pack })}
      onOpenTopic={() => setView({ name: "topic" })}
      onOpenCourse={() => setView({ name: "course" })}
      onOpenWords={() => setView({ name: "words" })}
      onOpenHanzi={() => setView({ name: "hanzi" })}
    />
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(false);
    setToken(value.trim());
    try {
      await api("/api/health");
      await api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
      onDone();
    } catch {
      clearToken();
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-center text-4xl font-extrabold tracking-tight text-green">
          lac
        </h1>
        <p className="mb-8 text-center text-sm text-muted">臺灣華語 · private access</p>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
          placeholder="Access token"
          autoFocus
          className="mb-3 w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-ink outline-none placeholder:text-muted focus:border-green"
        />
        {error && <p className="mb-3 text-sm text-red">That token wasn't accepted.</p>}
        <button
          onClick={() => void submit()}
          disabled={busy}
          className="btn3d w-full rounded-2xl border-greenedge bg-green px-4 py-3 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
        >
          Enter
        </button>
      </div>
    </div>
  );
}
