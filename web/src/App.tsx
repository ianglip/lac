import { useEffect, useState } from "react";
import type { Pack } from "../../shared/schemas";
import { api, ApiError, clearToken, getToken, setToken } from "./api";
import { CourseView } from "./CourseView";
import { HanziView } from "./HanziView";
import { Home } from "./Home";
import { useOverlayDismiss } from "./overlays";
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
  useOverlayDismiss(); // click-away / Escape closes the one open word hint

  useEffect(() => {
    // A stored token or the session cookie (PIN login) can both authenticate.
    api("/api/health")
      .then(() => {
        if (getToken()) {
          // refresh the cookie session so <audio> requests authenticate
          void api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
        }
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

// Auto-submit the PIN once this many digits are entered.
// (Ian: change this if you change the PIN length; the PIN value itself is a
// Worker secret — update it with `npx wrangler secret put PIN`.)
const PIN_LENGTH = 1;

const isMobile = () =>
  window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 640;

function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"pin" | "token">(() => (isMobile() ? "pin" : "token"));
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitToken(raw: string) {
    if (!raw.trim() || busy) return;
    setBusy(true);
    setError(null);
    setToken(raw.trim());
    try {
      await api("/api/health");
      await api("/api/session", { method: "POST", body: "{}" }).catch(() => {});
      onDone();
    } catch {
      clearToken();
      setError("That token wasn't accepted.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPin(pin: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/session/pin", { method: "POST", body: JSON.stringify({ pin }) });
      onDone();
    } catch (err) {
      setValue("");
      const status = err instanceof ApiError ? err.status : 0;
      setError(
        status === 429
          ? "Too many tries — locked for a few minutes."
          : status === 404
            ? "PIN login isn't set up."
            : "Wrong PIN.",
      );
    } finally {
      setBusy(false);
    }
  }

  function onPinChange(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, PIN_LENGTH);
    setValue(digits);
    if (digits.length >= PIN_LENGTH) void submitPin(digits);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-center text-4xl font-extrabold tracking-tight text-green">
          lac
        </h1>
        <p className="mb-8 text-center text-sm text-muted">臺灣華語 · private access</p>

        {mode === "pin" ? (
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            value={value}
            onChange={(e) => onPinChange(e.target.value)}
            placeholder="PIN"
            autoFocus
            disabled={busy}
            className="mb-3 w-full rounded-2xl border-2 border-line bg-panel px-4 py-4 text-center text-3xl tracking-[0.5em] text-ink outline-none placeholder:text-lg placeholder:tracking-normal placeholder:text-muted focus:border-green"
          />
        ) : (
          <>
            <input
              type="password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void submitToken(value)}
              placeholder="Access token"
              autoFocus
              className="mb-3 w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-ink outline-none placeholder:text-muted focus:border-green"
            />
            <button
              onClick={() => void submitToken(value)}
              disabled={busy}
              className="btn3d w-full rounded-2xl border-greenedge bg-green px-4 py-3 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
            >
              Enter
            </button>
          </>
        )}

        {error && <p className="mb-3 text-center text-sm text-red">{error}</p>}

        <button
          onClick={() => {
            setMode(mode === "pin" ? "token" : "pin");
            setValue("");
            setError(null);
          }}
          className="mx-auto mt-2 block text-sm text-muted underline"
        >
          {mode === "pin" ? "Use access token instead" : "Use PIN instead"}
        </button>
      </div>
    </div>
  );
}
