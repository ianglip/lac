// Settings: account, reading mode, device voice, sound effects.
import { useEffect, useState } from "react";
import { signOut, useAccount } from "../account";
import { AccountForm } from "./AccountForm";
import { useModalShell } from "../overlays";
import { useSettings, type PhoneticMode } from "../store";
import { currentVoice, mandarinVoices, onVoicesChanged, speakText, voiceIsTaiwan } from "../voice";

const READING: Array<{ mode: PhoneticMode; label: string; hint: string }> = [
  { mode: "pinyin", label: "pīnyīn", hint: "Tone-marked pinyin" },
  { mode: "zhuyin", label: "ㄅㄆ + pīn", hint: "Zhuyin with pinyin underneath" },
  { mode: "zhuyin-only", label: "ㄅㄆㄇ", hint: "Zhuyin alone — unlocked by the zhuyin sprint" },
];

export function SettingsModal({ onClose }: { onClose: () => void }) {
  useModalShell(onClose);
  const { phonetics, setPhonetics, zhuyinUnlocked, sound, toggleSound, voiceURI, setVoice } = useSettings();
  const [, bump] = useState(0);
  useEffect(() => onVoicesChanged(() => bump((n) => n + 1)), []);
  const voices = mandarinVoices();
  const active = currentVoice();
  const me = useAccount((s) => s.me);
  const [editing, setEditing] = useState(false);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-5"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-line bg-panel p-5">
        <h2 className="mb-4 text-xl font-extrabold">Settings</h2>

        {me && (
          <>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Account</h3>
            <div className="mb-5">
              {editing ? (
                <AccountForm onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />
              ) : (
                <div className="flex items-center gap-2 rounded-xl border-2 border-line bg-panel2 px-3 py-2">
                  <span className="flex-1">
                    Signed in as <span className="font-bold">{me.username}</span>
                  </span>
                  <button onClick={() => setEditing(true)} className="text-sm font-bold text-blue">
                    {me.hasPassword ? "Change password" : "Set password"}
                  </button>
                  {/* Without a password there would be no way back in. */}
                  {me.hasPassword && (
                    <button onClick={() => void signOut()} className="text-sm font-bold text-muted hover:text-ink">
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Readings</h3>
        <div className="mb-5 flex flex-col gap-2">
          {READING.map((r) => {
            const locked = r.mode === "zhuyin-only" && !zhuyinUnlocked;
            return (
              <button
                key={r.mode}
                disabled={locked}
                onClick={() => setPhonetics(r.mode)}
                className={`rounded-xl border-2 px-3 py-2 text-left disabled:opacity-50 ${
                  phonetics === r.mode ? "border-green bg-greensoft" : "border-line bg-panel2"
                }`}
              >
                <span className="font-bold">{r.label}</span>
                <span className="ml-2 text-sm text-muted">
                  {r.hint}
                  {locked ? " 🔒" : ""}
                </span>
              </button>
            );
          })}
        </div>

        <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Voice</h3>
        {voices.length === 0 ? (
          <p className="mb-5 text-sm text-muted">
            This device has no Mandarin voice installed, so words won't be spoken. On Android, install
            “Speech Recognition &amp; Synthesis” and add Chinese (Taiwan).
          </p>
        ) : (
          <div className="mb-5">
            <select
              value={voiceURI ?? ""}
              onChange={(e) => setVoice(e.target.value || null)}
              className="mb-2 w-full rounded-xl border-2 border-line bg-panel2 px-3 py-2"
            >
              <option value="">Best available ({voices[0]!.name})</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} · {v.lang}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-3">
              <button
                onClick={() => void speakText("你好，我在學中文。")}
                className="btn3d rounded-xl border-b-4 border-b-blue-900/70 bg-bluesoft px-3 py-1.5 text-sm font-bold"
              >
                🔊 Test
              </button>
              <span className="text-xs text-muted">
                {active?.name}
                {voiceIsTaiwan() ? "" : " — not a Taiwan voice"}
              </span>
            </div>
          </div>
        )}

        <label className="mb-5 flex items-center justify-between rounded-xl border-2 border-line bg-panel2 px-3 py-2">
          <span className="font-bold">Sound effects</span>
          <input type="checkbox" checked={sound} onChange={toggleSound} className="h-5 w-5" />
        </label>

        <button
          onClick={onClose}
          className="btn3d w-full rounded-2xl border-greenedge bg-green px-4 py-3 font-extrabold uppercase tracking-wide text-bg"
        >
          Done
        </button>
      </div>
    </div>
  );
}
