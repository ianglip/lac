// Back arrow + title, shared by every non-home screen.
import type { ReactNode } from "react";

export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: ReactNode;
  onBack: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-center gap-4">
      <button onClick={onBack} aria-label="Back" className="text-2xl text-muted hover:text-ink">
        ←
      </button>
      <h1 className="flex-1 text-2xl font-extrabold">{title}</h1>
      {right}
    </header>
  );
}

/** Standard page column. */
export function Screen({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">{children}</div>;
}
