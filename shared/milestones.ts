// Speedrun splits: fixed checkpoints on the way to reading Traditional Chinese.
// A count is the number of items of that kind in FSRS "Review" state — answered
// right enough times to have left the learning steps.

export type MilestoneKind = "zhuyin" | "radical" | "char" | "word" | "pattern";

export type Milestone = { key: string; kind: MilestoneKind; n: number; label: string };

const mk = (kind: MilestoneKind, n: number, label: string): Milestone => ({
  key: `${kind}:${n}`,
  kind,
  n,
  label,
});

export const MILESTONES: Milestone[] = [
  mk("zhuyin", 37, "All 37 zhuyin symbols"),
  mk("radical", 30, "30 radicals"),
  mk("radical", 60, "60 radicals — most characters covered"),
  mk("radical", 120, "120 radicals"),
  mk("radical", 214, "All 214 radicals"),
  mk("char", 100, "100 characters"),
  mk("char", 300, "300 characters"),
  mk("char", 600, "600 characters"),
  mk("char", 1000, "1,000 characters"),
  mk("word", 100, "100 words"),
  mk("word", 250, "250 words"),
  mk("word", 500, "500 words"),
  mk("word", 1000, "1,000 words"),
  mk("word", 2000, "2,000 words"),
  mk("pattern", 25, "25 grammar points"),
  mk("pattern", 60, "60 grammar points"),
  mk("pattern", 107, "All A1–A2 grammar"),
];

export type KindCounts = Partial<Record<MilestoneKind, number>>;

/** Keys of every milestone the counts have reached. */
export function reachedKeys(counts: KindCounts): string[] {
  return MILESTONES.filter((m) => (counts[m.kind] ?? 0) >= m.n).map((m) => m.key);
}

/** The next unreached milestone of a kind, or null when all are done. */
export function nextMilestone(kind: MilestoneKind, count: number): Milestone | null {
  return MILESTONES.find((m) => m.kind === kind && count < m.n) ?? null;
}
