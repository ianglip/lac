// Sign in or create an account (username + password). The owner's old PIN is
// offered only until the owner account has a password.
import { useEffect, useState } from "react";
import { errorText, signIn, signUp } from "./account";
import { api, ApiError } from "./api";

export function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup" | "pin">("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinOffered, setPinOffered] = useState(false);

  useEffect(() => {
    api<{ pin: boolean }>("/api/auth/status")
      .then((s) => setPinOffered(s.pin))
      .catch(() => {});
  }, []);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "pin") {
        await api("/api/session/pin", { method: "POST", body: JSON.stringify({ pin }) });
      } else if (mode === "signup") {
        await signUp(username.trim(), password);
      } else {
        await signIn(username.trim(), password);
      }
      onDone();
    } catch (err) {
      setPin("");
      if (mode === "pin") {
        const status = err instanceof ApiError ? err.status : 0;
        setError(status === 429 ? "Too many tries — locked for a few minutes." : "Wrong PIN.");
      } else {
        setError(errorText(err, mode === "signup" ? "Couldn't create the account." : "Couldn't sign in."));
      }
    } finally {
      setBusy(false);
    }
  }

  const switchTo = (m: typeof mode) => {
    setMode(m);
    setError(null);
  };
  const field =
    "mb-3 w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-ink outline-none placeholder:text-muted focus:border-green";

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <form
        className="w-full max-w-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1 className="mb-1 text-center text-4xl font-extrabold tracking-tight text-green">lac</h1>
        <p className="mb-8 text-center text-sm text-muted">臺灣華語 · Traditional Chinese speedrun</p>

        {mode === "pin" ? (
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="PIN"
            autoFocus
            disabled={busy}
            className={`${field} text-center text-2xl tracking-[0.4em] placeholder:text-base placeholder:tracking-normal`}
          />
        ) : (
          <>
            <input
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              autoFocus
              className={field}
            />
            <input
              name="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "Password (6+ characters)" : "Password"}
              className={field}
            />
          </>
        )}

        {error && <p className="mb-3 text-center text-sm text-red">{error}</p>}

        <button
          type="submit"
          disabled={busy || (mode === "pin" ? !pin : !username.trim() || !password)}
          className="btn3d w-full rounded-2xl border-greenedge bg-green px-4 py-3 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
        >
          {mode === "signup" ? "Create account" : "Sign in"}
        </button>

        <div className="mt-4 flex flex-col items-center gap-2 text-sm text-muted">
          {mode === "signin" ? (
            <button type="button" onClick={() => switchTo("signup")} className="underline">
              New here? Create an account
            </button>
          ) : (
            <button type="button" onClick={() => switchTo("signin")} className="underline">
              Have an account? Sign in
            </button>
          )}
          {pinOffered && mode !== "pin" && (
            <button type="button" onClick={() => switchTo("pin")} className="underline">
              Owner: sign in with the old PIN
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
