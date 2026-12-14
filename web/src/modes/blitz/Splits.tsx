// The splits board: words known against the word milestones, the day each was
// reached, and how far off the next one is at the pace of the last week.
import type { Splits } from "../../../../shared/blitz";

const day = (unix: number): string =>
  new Date(unix * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function pace(s: Splits): string {
  if (!s.next) return "Every word split reached.";
  if (s.etaDays === null || s.perDay <= 0) {
    return "No pace yet — a word counts as known once it has left the learning steps: two right answers.";
  }
  const rate = s.perDay >= 10 ? Math.round(s.perDay).toString() : s.perDay.toFixed(1);
  const when = new Date(Date.now() + s.etaDays * 86_400_000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  const span = s.days === 1 ? "today" : `the last ${s.days} days`;
  return `${rate} words/day over ${span} → ${s.next.label} in about ${s.etaDays} ${
    s.etaDays === 1 ? "day" : "days"
  } (${when}).`;
}

export function SplitsBoard({ splits, fresh = [] }: { splits: Splits; fresh?: readonly string[] }) {
  return (
    <section className="rounded-2xl border-2 border-line bg-panel px-4 py-4" data-testid="blitz-splits">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Splits</h2>
        <div className="text-sm text-muted">
          <span className="text-xl font-extrabold text-ink">{splits.known.toLocaleString()}</span> words known
        </div>
      </div>
      <ol className="flex flex-col gap-2">
        {splits.reached.map((m) => {
          const isNext = splits.next?.key === m.key;
          const done = m.reachedAt !== null;
          const justNow = fresh.includes(m.key);
          return (
            <li key={m.key}>
              <div className={`flex items-center gap-3 ${done || isNext ? "" : "opacity-50"}`}>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    done ? "bg-gold text-bg" : "border-2 border-line text-muted"
                  }`}
                >
                  {done ? "✓" : ""}
                </span>
                <span className="flex-1 font-bold">{m.label}</span>
                <span className={`text-sm tabular-nums ${justNow ? "font-extrabold text-gold" : "text-muted"}`}>
                  {done
                    ? justNow
                      ? "just now"
                      : day(m.reachedAt!)
                    : `${Math.max(0, m.n - splits.known).toLocaleString()} to go`}
                </span>
              </div>
              {isNext && (
                <div className="ml-9 mt-1.5">
                  <div className="h-2 overflow-hidden rounded-full bg-panel2">
                    <div
                      className="h-full rounded-full bg-gold"
                      style={{ width: `${Math.min(100, (splits.known / m.n) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-snug text-muted">{pace(splits)}</p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {splits.today.cards > 0 && (
        <p className="mt-3 border-t-2 border-line pt-3 text-xs text-muted">
          Today: {splits.today.cards} cards, {splits.today.correct} right, {Math.round(splits.today.seconds / 60)} min,{" "}
          {splits.today.xp} XP · {splits.activeDays} of the last 7 days active
        </p>
      )}
    </section>
  );
}
