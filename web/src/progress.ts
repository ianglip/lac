// Cross-mode progress (what is known per kind, streak, XP, splits) from /api/progress.
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export type Progress = {
  known: Record<string, number>;
  seen: Record<string, number>;
  totals: Record<string, number>;
  due: number;
  streak: number;
  today: { xp: number; cards: number; correct: number; seconds: number };
  xp: number;
  milestones: Array<{ key: string; reachedAt: number }>;
  startedAt: number | null;
};

/** Progress plus a `refresh` to call after a session ends. */
export function useProgress(): { progress: Progress | null; refresh: () => void } {
  const [progress, setProgress] = useState<Progress | null>(null);
  const refresh = useCallback(() => {
    api<Progress>("/api/progress")
      .then(setProgress)
      .catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);
  return { progress, refresh };
}
