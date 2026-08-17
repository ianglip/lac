import { expect, test } from "vitest";
import { applyReview, daysUntilDue, initSeen } from "../shared/srs";

const DAY = 86_400_000;
const t0 = new Date("2026-08-17T12:00:00Z");

test("intervals grow with consecutive correct reviews", () => {
  let s = applyReview(null, true, t0);
  const gaps: number[] = [];
  let now = t0;
  for (let i = 0; i < 5; i++) {
    now = new Date(s.dueAt * 1000);
    const before = now.getTime();
    s = applyReview(s.card, true, now);
    gaps.push((s.dueAt * 1000 - before) / DAY);
  }
  for (let i = 1; i < gaps.length; i++) {
    expect(gaps[i]!).toBeGreaterThan(gaps[i - 1]!);
  }
  // after 6 successful reviews the interval should be at least a week
  expect(gaps.at(-1)!).toBeGreaterThan(7);
});

test("a lapse shortens the next interval", () => {
  let s = applyReview(null, true, t0);
  let now = t0;
  for (let i = 0; i < 4; i++) {
    now = new Date(s.dueAt * 1000);
    s = applyReview(s.card, true, now);
  }
  const matureGap = daysUntilDue(s, now);
  now = new Date(s.dueAt * 1000);
  const lapsed = applyReview(s.card, false, now);
  const lapsedGap = daysUntilDue(lapsed, now);
  expect(lapsedGap).toBeLessThan(matureGap);
  expect(lapsedGap).toBeLessThan(2); // relearning comes back quickly
});

test("two-week simulated learner stays sane", () => {
  // 20 items introduced day 1; review whatever is due each day with 90% accuracy
  // (deterministic: every 10th review is wrong).
  const items = new Map<number, ReturnType<typeof applyReview>>();
  for (let i = 0; i < 20; i++) items.set(i, applyReview(null, true, t0));
  let reviews = 0;
  let flips = 0;
  for (let day = 1; day <= 14; day++) {
    const now = new Date(t0.getTime() + day * DAY);
    for (const [id, state] of items) {
      if (state.dueAt * 1000 <= now.getTime()) {
        flips++;
        const correct = flips % 10 !== 0;
        items.set(id, applyReview(state.card, correct, now));
        reviews++;
      }
    }
  }
  // Load should be bounded: nowhere near 20 reviews/day for 14 days
  expect(reviews).toBeGreaterThan(20);
  expect(reviews).toBeLessThan(120);
  // Everything should be scheduled into the future with growing stability
  const now = new Date(t0.getTime() + 14 * DAY);
  let future = 0;
  for (const s of items.values()) if (s.dueAt * 1000 > now.getTime()) future++;
  expect(future).toBeGreaterThan(15);
});
