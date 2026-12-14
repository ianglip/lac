// Login: PIN on phones, access token on desktop.
import { useState } from "react";
import { api, ApiError, clearToken, setToken } from "./api";

// Auto-submit the PIN once this many digits are entered.
// (Ian: change this if you change the PIN length; the PIN value itself is a
// Worker secret — update it with `npx wrangler secret put PIN`.)
const PIN_LENGTH = 1;

const isMobile = () =>
  window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 640;

export function Login({ onDone }: { onDone: () => void }) {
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
