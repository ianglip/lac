import { useEffect, useState } from "react";
import { api, clearToken, getToken, setToken } from "./api";

type Phase = "checking" | "login" | "ready";

export function App() {
  const [phase, setPhase] = useState<Phase>("checking");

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
      <div className="flex min-h-dvh items-center justify-center text-stone-400">
        …
      </div>
    );
  }
  if (phase === "login") return <Login onDone={() => setPhase("ready")} />;
  return <Home />;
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
        <h1 className="mb-1 text-center text-4xl font-extrabold tracking-tight text-lime-500">
          lac
        </h1>
        <p className="mb-8 text-center text-sm text-stone-400">
          臺灣華語 · private access
        </p>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
          placeholder="Access token"
          autoFocus
          className="mb-3 w-full rounded-2xl border-2 border-stone-700 bg-stone-800 px-4 py-3 text-stone-100 outline-none placeholder:text-stone-500 focus:border-lime-500"
        />
        {error && (
          <p className="mb-3 text-sm text-red-400">
            That token wasn't accepted.
          </p>
        )}
        <button
          onClick={() => void submit()}
          disabled={busy}
          className="w-full rounded-2xl border-b-4 border-lime-700 bg-lime-500 px-4 py-3 font-bold uppercase tracking-wide text-stone-900 transition active:translate-y-0.5 active:border-b-2 disabled:opacity-50"
        >
          Enter
        </button>
      </div>
    </div>
  );
}

function Home() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="text-center">
        <div className="mb-4 text-6xl">學</div>
        <h1 className="mb-2 text-2xl font-extrabold text-stone-100">
          lac is alive
        </h1>
        <p className="text-stone-400">
          Course engine, lessons, and speech are on the way.
        </p>
      </div>
    </div>
  );
}
