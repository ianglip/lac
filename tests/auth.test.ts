import { expect, test } from "vitest";
import { safeEqual } from "../shared/auth";

test("safeEqual matches identical tokens", async () => {
  expect(await safeEqual("abc123", "abc123")).toBe(true);
});

test("safeEqual rejects different tokens", async () => {
  expect(await safeEqual("abc123", "abc124")).toBe(false);
  expect(await safeEqual("", "abc124")).toBe(false);
  expect(await safeEqual("short", "a-much-longer-token")).toBe(false);
});
