// Choose or change your username and password.
import { useState } from "react";
import { errorText, saveAccount, useAccount } from "../account";

export function AccountForm({ onSaved, onCancel, cancelLabel = "Cancel" }: {
  onSaved: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const me = useAccount((s) => s.me);
  const [username, setUsername] = useState(me?.username ?? "");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return null;

  async function submit() {
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      await saveAccount({ username: username.trim(), password, ...(me!.hasPassword ? { current } : {}) });
      onSaved();
    } catch (err) {
      setError(errorText(err, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  }

  const field =
    "mb-2.5 w-full rounded-xl border-2 border-line bg-panel2 px-3 py-2.5 text-ink outline-none placeholder:text-muted focus:border-green";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="Username"
        className={field}
      />
      {me.hasPassword && (
        <input
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="Current password"
          className={field}
        />
      )}
      <input
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="New password (6+ characters)"
        className={field}
      />
      <input
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={(e) => setAgain(e.target.value)}
        placeholder="New password again"
        className={field}
      />
      {error && <p className="mb-2.5 text-sm text-red">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={busy || !username.trim() || !password || !again || (me.hasPassword && !current)}
          className="btn3d flex-[2] rounded-2xl border-greenedge bg-green px-4 py-2.5 font-extrabold uppercase tracking-wide text-bg disabled:opacity-50"
        >
          Save
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn3d flex-1 rounded-2xl border-2 border-b-4 border-line bg-panel px-3 py-2.5 font-bold text-muted"
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </form>
  );
}

/** Shown once to the owner after accounts arrived: pick the password for the account holding his progress. */
export function ChoosePassword({ onDone }: { onDone: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-2 text-2xl font-extrabold">Choose your password</h1>
        <p className="mb-5 text-sm text-muted">
          lac now has accounts, so friends can have their own. All your progress is on this one. Pick a password
          and use it to sign in on any device.
        </p>
        <AccountForm onSaved={onDone} onCancel={onDone} cancelLabel="Later" />
      </div>
    </div>
  );
}
