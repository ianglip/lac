import { useModalShell } from "../overlays";

export function ConfirmModal({
  title,
  body,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useModalShell(onCancel);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border-2 border-line bg-panel p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-2 text-xl font-extrabold">{title}</h2>
        <p className="mb-6 text-muted">{body}</p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="btn3d flex-1 rounded-xl border-2 border-b-4 border-line bg-panel2 px-4 py-2.5 font-bold"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="btn3d flex-1 rounded-xl border-b-4 border-rededge bg-red px-4 py-2.5 font-bold text-white disabled:opacity-50"
          >
            {busy ? "…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
