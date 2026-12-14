import { expect, test } from "vitest";
import { randomSeed, shuffle, withAnswer } from "../src/worker/lib";

test("shuffle is deterministic per seed", () => {
  expect(shuffle([1, 2, 3, 4, 5], 42)).toEqual(shuffle([1, 2, 3, 4, 5], 42));
});

test("the answer lands in every position about equally often", () => {
  const counts = [0, 0, 0, 0];
  const N = 4000;
  for (let i = 0; i < N; i++) counts[withAnswer("a", ["b", "c", "d"], randomSeed()).answer]!++;
  for (const c of counts) expect(c).toBeGreaterThan(N * 0.2); // 25% expected
  // Small seeds too (some modes seed with ids or indexes).
  const small = [0, 0, 0, 0];
  for (let s = 0; s < 400; s++) small[withAnswer("a", ["b", "c", "d"], s).answer]!++;
  for (const c of small) expect(c).toBeGreaterThan(60);
});

test("all orders of four appear", () => {
  const orders = new Set<string>();
  for (let s = 0; s < 2000; s++) orders.add(shuffle([1, 2, 3, 4], s * 7919 + 13).join(""));
  expect(orders.size).toBe(24);
});
