// The contract between an exercise renderer and the session player.
import type { Exercise } from "../../../../shared/schemas";

export type Grade = { correct: boolean; correctAnswer?: string; detail?: Record<string, unknown> };

/** An exercise registers a grader with the player whenever its answer state changes. */
export type Wire = { ready: boolean; grade: () => Grade };

export type Status = "active" | "correct" | "wrong";

export type Props<T extends Exercise["type"]> = {
  exercise: Extract<Exercise, { type: T }>;
  status: Status;
  onWire: (w: Wire) => void;
};
