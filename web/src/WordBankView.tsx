// Known word bank: search across characters, pinyin (toneless works), zhuyin,
// and English glosses; skip/unskip words; jump into the hanzi guide.
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { ConfirmModal } from "./components/Modal";
import { Reading } from "./reading";
import { useSettings } from "./store";

type WordRow = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  dueAt: number | null;
  source: string | null;
  lastReviewAt: number | null;
};
type Scope = "known" | "all" | "skipped";

export function WordBankView({
  onOpenHanzi,
  onExit,
}: {
  onOpenHanzi: (chars: string) => void;
  onExit: () => void;
}) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("known");
  const [rows, setRows] = useState<WordRow[] | null>(null);
  const [confirmSkip, setConfirmSkip] = useState<WordRow | null>(null);
  const [busy, setBusy] = useState(false);
  const phonetics = useSettings((s) => s.phonetics);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function refresh(query: string, sc: Scope) {
    api<{ words: WordRow[] }>(`/api/words?q=${encodeURIComponent(query)}&scope=${sc}`)
      .then((r) => setRows(r.words))
      .catch(() => setRows([]));
  }

  useEffect(() => {
    refresh("", scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSearch(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => refresh(value, scope), 250);
  }

  function onScope(sc: Scope) {
    setScope(sc);
    refresh(q, sc);
  }

  async function skip(row: WordRow) {
    setBusy(true);
    try {
      await api("/api/words/skip", { method: "POST", body: JSON.stringify({ itemId: row.id }) });
      refresh(q, scope);
    } finally {
      setBusy(false);
      setConfirmSkip(null);
    }
  }

  async function unskip(row: WordRow) {
    await api("/api/words/unskip", { method: "POST", body: JSON.stringify({ itemId: row.id }) });
    refresh(q, scope);
  }

  const now = Date.now() / 1000;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <header className="mb-6 flex items-center gap-4">
        <button onClick={onExit} aria-label="Back" className="text-2xl text-muted hover:text-ink">
          ←
        </button>
        <h1 className="text-2xl font-extrabold">Word bank</h1>
      </header>

      <input
        value={q}
        onChange={(e) => onSearch(e.target.value)}
        placeholder="Search 漢字, pinyin (nihao), ㄓㄨㄧㄣ, or English…"
        autoFocus
        className="mb-3 w-full rounded-2xl border-2 border-line bg-panel px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-green"
      />
      <div className="mb-5 flex gap-2">
        {(["known", "all", "skipped"] as Scope[]).map((sc) => (
          <button
            key={sc}
            onClick={() => onScope(sc)}
            className={`rounded-full border-2 px-3.5 py-1 text-sm font-bold capitalize ${
              scope === sc ? "border-green bg-greensoft" : "border-line bg-panel text-muted"
            }`}
          >
            {sc}
          </button>
        ))}
      </div>

      {rows === null ? (
        <p className="text-muted">…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted">
          {scope === "known" ? "Nothing learned yet — play a lesson first." : "No matches."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => {
            const skipped = r.source === "skipped";
            const due = !skipped && r.dueAt !== null && r.dueAt <= now;
            return (
              <div
                key={r.id}
                className={`flex items-center gap-3 rounded-xl border-2 border-line bg-panel px-4 py-2.5 ${skipped ? "opacity-60" : ""}`}
              >
                <button
                  onClick={() => onOpenHanzi(r.trad)}
                  title="Open in Hanzi guide"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="text-2xl font-semibold">{r.trad}</span>
                  <Reading
                    token={{ t: r.trad, p: r.pinyin ?? undefined, z: r.zhuyin ?? undefined }}
                    mode={phonetics === "off" ? "pinyin" : phonetics}
                    className="shrink-0 text-sm"
                  />
                  <span className="truncate text-sm text-muted">{r.gloss}</span>
                </button>
                {due && (
                  <span className="shrink-0 rounded-full bg-gold/20 px-2 py-0.5 text-xs font-bold text-gold">
                    due
                  </span>
                )}
                {skipped ? (
                  <button
                    onClick={() => void unskip(r)}
                    className="shrink-0 rounded-lg border-2 border-line bg-panel2 px-2.5 py-1 text-xs font-bold"
                  >
                    Unskip
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmSkip(r)}
                    className="shrink-0 rounded-lg border-2 border-rededge bg-red px-2.5 py-1 text-xs font-bold text-white"
                  >
                    Skip
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmSkip && (
        <ConfirmModal
          title={`Skip ${confirmSkip.trad}?`}
          body="It will never be taught, drilled, or used in generated lessons again. You can undo this here any time."
          confirmLabel="Skip it"
          busy={busy}
          onConfirm={() => void skip(confirmSkip)}
          onCancel={() => setConfirmSkip(null)}
        />
      )}
    </div>
  );
}
